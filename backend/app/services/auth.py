"""Authentication rules. Knows nothing about HTTP or cookies."""

import hashlib
import logging

from redis.asyncio import Redis
from redis.exceptions import RedisError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.exceptions import InvalidCredentials, TooManyAttempts
from app.core.security import (
    create_access_token,
    decode_access_token,
    generate_dummy_password_hash,
    verify_password,
)
from app.crud import users as users_crud
from app.models import User
from app.services.users import reactivate_account

logger = logging.getLogger(__name__)

_DUMMY_PASSWORD_HASH = generate_dummy_password_hash()

# Rate limiting fails OPEN: if Redis is unreachable, the three helpers below log a
# warning and let the login go ahead unthrottled. The tradeoff: while Redis is
# down, guessing passwords is unlimited (bcrypt still slows each guess), but no
# user is locked out of their account by an infrastructure fault. Only
# RedisError is caught, so a bug in this code still surfaces as a 500.


async def authenticate(db: AsyncSession, email: str, password: str, ip: str, redis: Redis) -> User:
    user = await users_crud.get_by_email(db, email)
    password_hash = user.password_hash if user is not None else _DUMMY_PASSWORD_HASH
    password_verified = verify_password(password, password_hash)
    if user is None or not password_verified:
        await _increment_login_counter(email, ip, redis)
        raise InvalidCredentials()
    if not user.is_active:
        await reactivate_account(db, user)
    await _reset_login_counter(email, redis)
    return user


async def login(db: AsyncSession, email: str, password: str, ip: str, redis: Redis) -> str:
    """Check the credentials and return a new access token."""
    # Before authenticate(): a blocked request must never cost a bcrypt run.
    await _check_login_limits(email, ip, redis)
    user = await authenticate(db, email, password, ip, redis)
    return create_access_token(subject=str(user.id))


async def get_user_from_token(db: AsyncSession, token: str) -> User | None:
    user_id = decode_access_token(token)
    if user_id is None:
        return None

    try:
        user_id = int(user_id)
    except ValueError:
        return None

    user = await users_crud.get_by_id(db, user_id)
    if user is None or not user.is_active:
        return None

    return user


async def _check_login_limits(email: str, ip: str, redis: Redis) -> None:
    """Raise TooManyAttempts if the email or the IP is over its failure limit."""
    email_key = _email_fail_key(email)
    ip_key = _ip_fail_key(ip)

    # One round trip. The pipeline is a MULTI/EXEC transaction, so each count
    # and its TTL are read at the same instant. execute() returns the results
    # in the order the commands were queued.
    try:
        async with redis.pipeline() as pipe:
            pipe.get(email_key)
            pipe.ttl(email_key)
            pipe.get(ip_key)
            pipe.ttl(ip_key)
            email_count, email_ttl, ip_count, ip_ttl = await pipe.execute()
    except RedisError:
        # Fail open (see the note at the top). No email in the log, for the same
        # reason it's hashed in the Redis key.
        logger.warning("Redis unavailable: login rate limit not checked", exc_info=True)
        return

    # GET returns None for a missing key, and a str otherwise (decode_responses=True).
    blocking_ttls = []
    if int(email_count or 0) >= settings.LOGIN_MAX_FAILS_PER_EMAIL:
        blocking_ttls.append(email_ttl)
    if int(ip_count or 0) >= settings.LOGIN_MAX_FAILS_PER_IP:
        blocking_ttls.append(ip_ttl)

    if blocking_ttls:
        # The same error whichever counter tripped; only the wait differs.
        raise TooManyAttempts(retry_after=max(_retry_after(ttl) for ttl in blocking_ttls))


def _retry_after(ttl: int) -> int:
    """Turn a Redis TTL into a usable Retry-After value in seconds."""
    if ttl == -1:
        # The key has no expiry. EXPIRE ... NX in the same transaction as INCR
        # should make this impossible; if it happens anyway, send the full window
        # rather than a meaningless header.
        return settings.LOGIN_WINDOW_SECONDS
    # TTL rounds, so it can say 0 with under a second left, and -2 means the key
    # just expired. Never tell the client to wait 0 or fewer seconds.
    return max(ttl, 1)


async def _increment_login_counter(email: str, ip: str, redis: Redis) -> None:
    email_key = _email_fail_key(email)
    ip_key = _ip_fail_key(ip)
    try:
        async with redis.pipeline() as pipe:
            pipe.incr(email_key)
            pipe.expire(email_key, settings.LOGIN_WINDOW_SECONDS, nx=True)
            pipe.incr(ip_key)
            pipe.expire(ip_key, settings.LOGIN_WINDOW_SECONDS, nx=True)
            await pipe.execute()
    except RedisError:
        # Fail open: the caller still raises InvalidCredentials, just uncounted.
        logger.warning("Redis unavailable: failed login not counted", exc_info=True)


async def _reset_login_counter(email: str, redis: Redis) -> None:
    try:
        await redis.delete(_email_fail_key(email))
    except RedisError:
        # Fail open: the login succeeds; the stale counter expires on its own.
        logger.warning("Redis unavailable: email fail counter not reset", exc_info=True)


# Helper to hash email before storing it in Redis
def _email_fail_key(email: str) -> str:
    email_cleaned = email.strip().lower()
    email_hashed = hashlib.sha256(email_cleaned.encode()).hexdigest()
    email_str = "login:fail:email:" + email_hashed
    return email_str


def _ip_fail_key(ip: str) -> str:
    ip_cleaned = ip.strip()
    return "login:fail:ip:" + ip_cleaned
