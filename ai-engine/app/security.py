import hmac
from fastapi import Header, HTTPException, status
from app.config import settings


async def verify_service_key(
    x_service_key: str | None = Header(default=None, alias="X-Service-Key"),
) -> str:
    """Validate internal Node.js -> Python service authentication header."""
    if not settings.service_key or settings.service_key == "dev-insecure-change-me":
        # Allow local dev only if caller sends the configured key explicitly
        expected = settings.service_key
    else:
        expected = settings.service_key

    if not x_service_key or not hmac.compare_digest(x_service_key, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing X-Service-Key.",
        )
    return x_service_key