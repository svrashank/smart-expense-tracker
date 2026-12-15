"""FastAPI dependencies shared by all routers."""

from collections.abc import AsyncGenerator
from typing import Annotated

import redis.asyncio as redis
from fastapi import Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.cookies import AuthCookie
from app.core.database import async_session
from app.core.exceptions import NotAuthenticated
from app.core.redis import redis_client
from app.models import User
from app.services import auth as auth_service


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with async_session() as session:
        yield session


SessionDep = Annotated[AsyncSession, Depends(get_db)]


async def get_current_user(db: SessionDep, token: AuthCookie = None) -> User:
    if token is None:
        raise NotAuthenticated()
    user = await auth_service.get_user_from_token(db, token)
    if user is None:
        raise NotAuthenticated()
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


async def get_redis() -> redis.Redis:
    return redis_client


RedisDep = Annotated[redis.Redis, Depends(get_redis)]


def get_ip_from_request(request: Request) -> str:
    """The client's IP, from the connection (not from any header).

    Behind a reverse proxy this is the proxy's address until uvicorn runs with
    --proxy-headers (Phase 5). `client` is None only for odd ASGI servers; they
    then share one IP counter rather than crash the login.
    """
    return request.client.host if request.client is not None else "unknown"
