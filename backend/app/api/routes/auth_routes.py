from fastapi import (
    APIRouter,

    HTTPException,

    Request,

    Response
)
from app.core.security import (
    create_guest_token,
    GUEST_TOKEN_MINUTES
)

from app.core.guest_access import (
    guest_access_enabled,
    consume_quota
)
from app.config.settings import settings

from app.core.security import (
    verify_access_key,

    create_access_token
)

from app.schemas.auth import (
    LoginRequest,

    LoginResponse,

    AuthUserResponse
)

from app.schemas.response import APIResponse

from app.utils.response import success_response

router = APIRouter(
    prefix="/auth",

    tags=["Authentication"]
)

# -----------------------------------------
# Login
# -----------------------------------------

@router.post(
    "/login",

    response_model=APIResponse[
        LoginResponse
    ]
)
async def login(
    request: Request,

    response: Response,

    payload: LoginRequest
):

    if not settings.AUTH_ENABLED:

        raise HTTPException(
            status_code=503,

            detail="Authentication is disabled"
        )

    valid = verify_access_key(
        payload.access_key.get_secret_value()
    )

    if not valid:

        raise HTTPException(
            status_code=401,

            detail="Invalid access key"
        )

    token = create_access_token()

    response.headers[
        "Cache-Control"
    ] = "no-store"

    return success_response(
        request=request,

        message="Login successful",

        data={
            "access_token": token,

            "token_type": "bearer",

            "expires_in": (
                settings.AUTH_TOKEN_MINUTES
                * 60
            )
        }
    )

# -----------------------------------------
# Retrieve authenticated user
# -----------------------------------------

@router.get(
    "/me",

    response_model=APIResponse[
        AuthUserResponse
    ]
)
async def get_current_user(
    request: Request
):

    user = getattr(
        request.state,

        "auth_user",

        None
    )

    if not user:

        raise HTTPException(
            status_code=401,

            detail="Authentication required"
        )

    return success_response(
        request=request,

        message="Authenticated user retrieved",

        data={
            "id": user["sub"],

            "role": user["role"]
        }
    )
@router.post(
    "/guest",
    response_model=APIResponse[LoginResponse]
)
async def guest_login(
    request: Request,
    response: Response
):

    if not guest_access_enabled():

        raise HTTPException(
            status_code=403,
            detail="Guest access is disabled"
        )

    await consume_quota(
        action="session",
        subject="global",
        limit=50
    )

    token = create_guest_token()

    response.headers["Cache-Control"] = "no-store"

    return success_response(
        request=request,

        message="Guest session created",

        data={
            "access_token": token,

            "token_type": "bearer",

            "expires_in": (
                GUEST_TOKEN_MINUTES * 60
            )
        }
    )