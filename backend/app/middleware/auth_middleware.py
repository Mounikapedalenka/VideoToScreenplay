import re

from fastapi import HTTPException

from pymongo.errors import PyMongoError

from starlette.datastructures import Headers
from starlette.responses import JSONResponse

from app.config.settings import settings

from app.core.security import verify_access_token

from app.core.guest_access import (
    authorize_guest_request
)

class AuthenticationMiddleware:

    def __init__(self, app):

        self.app = app

        self.prefix = settings.API_PREFIX.rstrip("/")

    async def reject(
        self,
        scope,
        receive,
        send,
        status_code,
        message
    ):

        headers = {
            "Cache-Control": "no-store"
        }

        if status_code == 401:

            headers["WWW-Authenticate"] = "Bearer"

        response = JSONResponse(
            status_code=status_code,

            content={
                "success": False,
                "message": message
            },

            headers=headers
        )

        await response(
            scope,
            receive,
            send
        )

    async def __call__(
        self,
        scope,
        receive,
        send
    ):

        if scope["type"] != "http":

            await self.app(
                scope,
                receive,
                send
            )

            return

        method = scope.get("method", "")
        path = scope.get("path", "")

        public_request = (
            method == "OPTIONS"

            or (
                method == "POST"
                and path in {
                    f"{self.prefix}/auth/login",
                    f"{self.prefix}/auth/guest"
                }
            )

            or (
                method in {"GET", "HEAD"}
                and path == f"{self.prefix}/health"
            )
        )

        if public_request:

            await self.app(
                scope,
                receive,
                send
            )

            return

        headers = Headers(scope=scope)

        if settings.AUTH_ENABLED:

            authorization = headers.get(
                "Authorization",
                ""
            )

            parts = authorization.split()

            if (
                len(parts) != 2
                or parts[0].lower() != "bearer"
            ):

                await self.reject(
                    scope,
                    receive,
                    send,
                    401,
                    "Authentication required"
                )

                return

            user = verify_access_token(parts[1])

            if user is None:

                await self.reject(
                    scope,
                    receive,
                    send,
                    401,
                    "Invalid or expired access token"
                )

                return

            scope.setdefault(
                "state",
                {}
            )["auth_user"] = user

            if user["role"] == "guest":

                try:

                    await authorize_guest_request(
                        method=method,
                        path=path,
                        prefix=self.prefix,
                        guest_id=user["sub"],
                        headers=headers
                    )

                except HTTPException as exc:

                    await self.reject(
                        scope,
                        receive,
                        send,
                        exc.status_code,
                        exc.detail
                    )

                    return

                except PyMongoError:

                    await self.reject(
                        scope,
                        receive,
                        send,
                        503,
                        "Database temporarily unavailable"
                    )

                    return

        # Preserve existing hybrid mode restrictions.

        if (
            settings.PROCESSING_MODE == "hybrid"
            and method not in {
                "GET",
                "HEAD",
                "OPTIONS"
            }
        ):

            allowed_upload = (
                method == "POST"
                and path == (
                    f"{self.prefix}/videos/upload"
                )
            )

            allowed_processing = (
                method == "POST"

                and re.fullmatch(
                    re.escape(self.prefix)
                    + r"/hybrid/[^/]+/start",
                    path
                ) is not None
            )
            allowed_browser_save = (
                method == "POST"
                and re.fullmatch(
                    re.escape(self.prefix)
                    + r"/browser/[a-f0-9]{24}/results",
                    path
                ) is not None
            )

            if not (
                allowed_upload
                or allowed_processing
                or allowed_browser_save
            ):

                await self.reject(
                    scope,
                    receive,
                    send,
                    409,
                    "This operation is not yet "
                    "available in hybrid mode"
                )

                return

        await self.app(
            scope,
            receive,
            send
        )