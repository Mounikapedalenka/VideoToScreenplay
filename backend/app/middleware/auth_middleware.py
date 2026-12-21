import re

from starlette.datastructures import Headers

from starlette.responses import JSONResponse

from app.config.settings import settings

from app.core.security import (
    verify_access_token
)

class AuthenticationMiddleware:

    def __init__(self, app):

        self.app = app

        self.prefix = (
            settings.API_PREFIX.rstrip("/")
        )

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

            headers[
                "WWW-Authenticate"
            ] = "Bearer"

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

        method = scope.get(
            "method",
            ""
        )

        path = scope.get(
            "path",
            ""
        )

        # Allow CORS preflight.

        if method == "OPTIONS":

            await self.app(
                scope,

                receive,

                send
            )

            return

        # Public login endpoint.

        if (
            method == "POST"

            and path
            == f"{self.prefix}/auth/login"
        ):

            await self.app(
                scope,

                receive,

                send
            )

            return

        # Public backend health check.

        if (
            method in {"GET", "HEAD"}

            and path
            == f"{self.prefix}/health"
        ):

            await self.app(
                scope,

                receive,

                send
            )

            return

        # Authenticate all other requests.

        if settings.AUTH_ENABLED:

            headers = Headers(
                scope=scope
            )

            authorization = headers.get(
                "Authorization",

                ""
            )

            parts = authorization.split()

            if (
                len(parts) != 2

                or parts[0].lower()
                != "bearer"
            ):

                await self.reject(
                    scope,

                    receive,

                    send,

                    401,

                    "Authentication required"
                )

                return

            user = verify_access_token(
                parts[1]
            )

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

        # -------------------------------------
        # Hybrid mode processing protection
        # -------------------------------------

        if settings.PROCESSING_MODE == "hybrid":

            if method not in {
                "GET",

                "HEAD",

                "OPTIONS"
            }:

                allowed_upload = (
                    method == "POST"

                    and path
                    == f"{self.prefix}/videos/upload"
                )

                allowed_processing = (
                    method == "POST"

                    and re.fullmatch(
                        (
                            re.escape(self.prefix)

                            + r"/processing/[^/]+/start"
                        ),

                        path
                    )
                    is not None
                )

                if not (
                    allowed_upload

                    or allowed_processing
                ):

                    await self.reject(
                        scope,

                        receive,

                        send,

                        409,

                        (
                            "This operation is not yet "
                            "available in hybrid mode"
                        )
                    )

                    return

        await self.app(
            scope,

            receive,

            send
        )