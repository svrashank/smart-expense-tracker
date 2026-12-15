import redis.asyncio as redis

from app.core.config import settings

# Short timeouts: login fails open when Redis is down (services/auth.py), and
# without these a dead Redis host would make every login hang instead.
redis_client = redis.from_url(
    settings.REDIS_URL,
    decode_responses=True,
    socket_connect_timeout=0.5,
    socket_timeout=0.5,
)
