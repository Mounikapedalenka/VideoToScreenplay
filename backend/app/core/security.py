import hmac
import re

from datetime import datetime, timedelta, timezone
from uuid import uuid4

import jwt

from app.config.settings import settings


JWT_ALGORITHM = "HS256"
JWT_ISSUER = "scriptvision-api"
JWT_AUDIENCE = "scriptvision-workspace"

GUEST_TOKEN_MINUTES = 1440


def validate_auth_settings():

    if (
        settings.is_production
        or settings.PROCESSING_MODE == "hybrid"
    ) and not settings.AUTH_ENABLED:

        raise RuntimeError(
            "Authentication must be enabled "
            "in production and hybrid mode"
        )

    if not settings.AUTH_ENABLED:
        return

    access_key = (
        settings.DEMO_ACCESS_KEY.get_secret_value()
    )

    jwt_secret = (
        settings.AUTH_JWT_SECRET.get_secret_value()
    )

    if len(access_key) < 32:
        raise RuntimeError(
            "DEMO_ACCESS_KEY must contain "
            "at least 32 characters"
        )

    if len(jwt_secret) < 32:
        raise RuntimeError(
            "AUTH_JWT_SECRET must contain "
            "at least 32 characters"
        )

    if access_key == jwt_secret:
        raise RuntimeError(
            "Access key and JWT secret "
            "must be different"
        )


def verify_access_key(provided_key: str):

    if len(provided_key) > 256:
        return False

    expected_key = (
        settings.DEMO_ACCESS_KEY.get_secret_value()
    )

    return hmac.compare_digest(
        provided_key.encode("utf-8"),
        expected_key.encode("utf-8")
    )


def issue_token(subject, role, minutes):

    now = datetime.now(timezone.utc)

    payload = {
        "sub": subject,
        "role": role,
        "iss": JWT_ISSUER,
        "aud": JWT_AUDIENCE,
        "iat": now,
        "nbf": now,
        "exp": now + timedelta(minutes=minutes),
        "jti": str(uuid4())
    }

    return jwt.encode(
        payload,
        settings.AUTH_JWT_SECRET.get_secret_value(),
        algorithm=JWT_ALGORITHM
    )


def create_access_token():

    return issue_token(
        subject="workspace-owner",
        role="owner",
        minutes=settings.AUTH_TOKEN_MINUTES
    )


def create_guest_token():

    return issue_token(
        subject=f"guest:{uuid4().hex}",
        role="guest",
        minutes=GUEST_TOKEN_MINUTES
    )


def verify_access_token(token: str):

    if not token or len(token) > 4096:
        return None

    try:

        payload = jwt.decode(
            token,

            settings.AUTH_JWT_SECRET.get_secret_value(),

            algorithms=[JWT_ALGORITHM],

            issuer=JWT_ISSUER,

            audience=JWT_AUDIENCE,

            options={
                "require": [
                    "sub",
                    "role",
                    "iss",
                    "aud",
                    "iat",
                    "nbf",
                    "exp",
                    "jti"
                ]
            }
        )

        subject = payload.get("sub")
        role = payload.get("role")

        if (
            role == "owner"
            and subject == "workspace-owner"
        ):
            return payload

        if (
            role == "guest"
            and settings.GUEST_ACCESS_ENABLED
            and settings.PROCESSING_MODE == "hybrid"
            and isinstance(subject, str)
            and re.fullmatch(
                r"guest:[a-f0-9]{32}",
                subject
            )
        ):
            return payload

        return None

    except jwt.InvalidTokenError:

        return None