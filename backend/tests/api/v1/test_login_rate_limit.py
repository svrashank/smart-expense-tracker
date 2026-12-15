"""Tests for B-15: login rate limiting (services/auth.py, the 429 in api/errors.py).

Every test gets its own empty fake Redis from conftest.py. In-process requests
all come from the same client address, so they all share one IP counter.
"""

import asyncio

import pytest
from fakeredis import FakeAsyncRedis, FakeServer
from httpx import AsyncClient, Response

from app.api.deps import get_redis
from app.core.config import settings
from app.main import app

LOGIN = "/api/v1/auth/login"


async def login(client: AsyncClient, email: str, password: str) -> Response:
    return await client.post(LOGIN, data={"username": email, "password": password})


async def fail_logins(client: AsyncClient, email: str, times: int) -> None:
    for _ in range(times):
        response = await login(client, email, "wrong-password")
        assert response.status_code == 401, response.text


def assert_throttled(response: Response) -> None:
    assert response.status_code == 429
    assert response.json() == {
        "code": "TOO_MANY_ATTEMPTS",
        "detail": "Too many login attempts. Please try again later.",
    }
    retry_after = int(response.headers["Retry-After"])
    assert 1 <= retry_after <= settings.LOGIN_WINDOW_SECONDS
    assert "access_token" not in response.cookies


async def test_sixth_attempt_after_five_failures_is_throttled(
    client: AsyncClient, user: dict[str, str]
) -> None:
    await fail_logins(client, user["email"], settings.LOGIN_MAX_FAILS_PER_EMAIL)

    assert_throttled(await login(client, user["email"], "wrong-password"))


async def test_blocked_email_stays_blocked_with_the_right_password(
    client: AsyncClient, user: dict[str, str]
) -> None:
    await fail_logins(client, user["email"], settings.LOGIN_MAX_FAILS_PER_EMAIL)

    assert_throttled(await login(client, user["email"], user["password"]))


async def test_success_resets_the_email_counter(client: AsyncClient, user: dict[str, str]) -> None:
    under_limit = settings.LOGIN_MAX_FAILS_PER_EMAIL - 1
    await fail_logins(client, user["email"], under_limit)
    assert (await login(client, user["email"], user["password"])).status_code == 200

    # Without the reset, the count would now be over the limit and this would be a 429.
    await fail_logins(client, user["email"], under_limit)
    assert (await login(client, user["email"], user["password"])).status_code == 200


async def test_success_does_not_reset_the_ip_counter(
    client: AsyncClient, user: dict[str, str], fake_redis: FakeAsyncRedis
) -> None:
    await fail_logins(client, "someone-else@example.com", 2)
    assert (await login(client, user["email"], user["password"])).status_code == 200

    ip_keys = await fake_redis.keys("login:fail:ip:*")
    assert len(ip_keys) == 1
    assert await fake_redis.get(ip_keys[0]) == "2"


async def test_ip_limit_trips_across_different_emails(
    client: AsyncClient, user: dict[str, str], monkeypatch: pytest.MonkeyPatch
) -> None:
    # Smaller limit to keep the test fast; it stays under the email limit, so
    # only the IP counter can be what trips.
    monkeypatch.setattr(settings, "LOGIN_MAX_FAILS_PER_IP", 3)
    for i in range(3):
        await fail_logins(client, f"guess{i}@example.com", 1)

    # A different email, and the right password: the IP is still blocked.
    assert_throttled(await login(client, user["email"], user["password"]))


async def test_login_works_again_after_the_window(
    client: AsyncClient, user: dict[str, str], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "LOGIN_WINDOW_SECONDS", 1)
    await fail_logins(client, user["email"], settings.LOGIN_MAX_FAILS_PER_EMAIL)
    assert_throttled(await login(client, user["email"], user["password"]))

    await asyncio.sleep(1.1)

    assert (await login(client, user["email"], user["password"])).status_code == 200


async def test_unknown_email_is_counted_and_throttled_the_same_way(client: AsyncClient) -> None:
    # Same 401s, then the same 429, so the limit doesn't reveal which emails exist.
    await fail_logins(client, "nobody@example.com", settings.LOGIN_MAX_FAILS_PER_EMAIL)

    assert_throttled(await login(client, "nobody@example.com", "wrong-password"))


async def test_unknown_email_with_the_dummy_password_is_rejected(client: AsyncClient) -> None:
    # The dummy hash in services/auth.py is made from this password. A match
    # against it must still fail, not crash on the missing user.
    response = await login(client, "nobody@example.com", "dummy_password")

    assert response.status_code == 401
    assert response.json()["code"] == "INVALID_CREDENTIALS"


async def test_email_counter_ignores_case_and_spaces(
    client: AsyncClient, user: dict[str, str]
) -> None:
    variants = [user["email"].upper(), f"  {user['email']}  ", user["email"].title()]
    for i in range(settings.LOGIN_MAX_FAILS_PER_EMAIL):
        await fail_logins(client, variants[i % len(variants)], 1)

    assert_throttled(await login(client, user["email"], user["password"]))


async def test_redis_keys_never_hold_the_email(
    client: AsyncClient, user: dict[str, str], fake_redis: FakeAsyncRedis
) -> None:
    await fail_logins(client, user["email"], 1)

    keys = await fake_redis.keys("*")
    assert keys  # the failure was counted
    assert all("@" not in key and "example" not in key for key in keys)
    # Every counter has an expiry, so none can block forever.
    for key in keys:
        assert 0 < await fake_redis.ttl(key) <= settings.LOGIN_WINDOW_SECONDS


async def test_login_fails_open_when_redis_is_down(
    client: AsyncClient, user: dict[str, str]
) -> None:
    server = FakeServer()
    server.connected = False  # every command now raises redis ConnectionError
    down = FakeAsyncRedis(server=server, decode_responses=True)
    app.dependency_overrides[get_redis] = lambda: down

    assert (await login(client, user["email"], user["password"])).status_code == 200
    assert (await login(client, user["email"], "wrong-password")).status_code == 401
