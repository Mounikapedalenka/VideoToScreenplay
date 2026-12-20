from typing import Any

from fastapi import Request

from app.schemas.response import APIResponse


def success_response(
    request: Request,
    message: str,
    data: Any = None
):

    return APIResponse(
        success=True,
        message=message,
        data=data,
        request_id=getattr(
            request.state,
            "request_id",
            None
        )
    )