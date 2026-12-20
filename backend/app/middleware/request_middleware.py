from time import perf_counter
from uuid import uuid4

from starlette.datastructures import MutableHeaders

from app.config.logging import logger


class RequestMiddleware:

    def __init__(self, app):

        self.app = app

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

        request_id = str(uuid4())

        scope.setdefault(
            "state",
            {}
        )["request_id"] = request_id

        start_time = perf_counter()

        status_code = 500

        async def send_wrapper(message):

            nonlocal status_code

            if message["type"] == "http.response.start":

                status_code = message["status"]

                duration = (
                    perf_counter() - start_time
                ) * 1000

                headers = MutableHeaders(
                    scope=message
                )

                headers["X-Request-ID"] = request_id

                headers["X-Process-Time"] = (
                    f"{duration:.2f}ms"
                )

            await send(message)

        try:

            await self.app(
                scope,
                receive,
                send_wrapper
            )

        finally:

            duration = (
                perf_counter() - start_time
            ) * 1000

            logger.info(
                "%s %s | status=%s | "
                "duration=%.2fms | request_id=%s",
                scope.get("method"),
                scope.get("path"),
                status_code,
                duration,
                request_id
            )