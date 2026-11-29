from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import health
from app.api.errors import register_error_handlers
from app.api.v1.router import api_router
from app.core.config import settings
from app.core.redis import redis_client


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: fail now, not on the first login, if Redis is unreachable.
    await redis_client.ping()
    yield
    # Shutdown: close the client and its connection pool.
    await redis_client.aclose()


app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        f"http://localhost:{settings.FRONTEND_PORT}",
        f"http://127.0.0.1:{settings.FRONTEND_PORT}",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Retry-After"],
)

register_error_handlers(app)

app.include_router(api_router, prefix="/api/v1")
app.include_router(health.router, tags=["Health"])
