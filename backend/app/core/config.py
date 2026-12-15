from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

ENV_PATH = Path(__file__).resolve().parents[3] / ".env"


class Settings(BaseSettings):
    """
    Base class for settings
    """

    model_config = SettingsConfigDict(env_file=ENV_PATH, env_file_encoding="utf-8")
    POSTGRES_USER: str
    POSTGRES_PASSWORD: str
    POSTGRES_DB: str
    POSTGRES_SERVER: str
    POSTGRES_PORT: int
    DATABASE_URL: str
    ALGORITHM: str
    SCHEME: str
    FRONTEND_PORT: int
    BACKEND_PORT: int
    JWT_SECRET_KEY: str
    EXPIRES_DELTA: int
    LOG_SQL: bool
    TEST_DATABASE_URL: str | None = None
    TEST_POSTGRES_DB: str | None = None
    REDIS_URL: str
    LOGIN_MAX_FAILS_PER_EMAIL: int = 5
    LOGIN_MAX_FAILS_PER_IP: int = 20
    LOGIN_WINDOW_SECONDS: int = 900


settings = Settings()
