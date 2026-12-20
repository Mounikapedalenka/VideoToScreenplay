from http import HTTPStatus

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from starlette.exceptions import (
    HTTPException as StarletteHTTPException
)

from app.config.logging import logger

from app.core.exceptions import AppException

from app.schemas.response import (
    APIErrorResponse,
    ErrorDetails
)


def build_error_response(
    request: Request,
    status_code: int,
    message: str,
    code: str,
    details=None,
    headers=None
):

    request_id = getattr(
        request.state,
        "request_id",
        None
    )

    response = APIErrorResponse(
        success=False,
        message=message,
        error=ErrorDetails(
            code=code,
            details=details
        ),
        request_id=request_id
    )

    return JSONResponse(
        status_code=status_code,
        content=response.model_dump(mode="json"),
        headers=headers
    )


async def app_exception_handler(
    request: Request,
    exc: AppException
):

    log_method = (
        logger.error
        if exc.status_code >= 500
        else logger.warning
    )

    log_method(
        "Application exception | request_id=%s | code=%s",
        getattr(request.state, "request_id", None),
        exc.code
    )

    return build_error_response(
        request=request,
        status_code=exc.status_code,
        message=(
            exc.message
            if exc.status_code < 500
            else "Application service error"
        ),
        code=exc.code,
        details=(
            exc.details
            if exc.status_code < 500
            else None
        )
    )


async def validation_exception_handler(
    request: Request,
    exc: RequestValidationError
):

    errors = []

    for error in exc.errors():

        errors.append({
            "field": ".".join(
                str(location)
                for location in error["loc"]
            ),
            "message": error["msg"],
            "type": error["type"]
        })

    logger.warning(
        "Request validation failed | request_id=%s",
        getattr(request.state, "request_id", None)
    )

    return build_error_response(
        request=request,
        status_code=422,
        message="Request validation failed",
        code="VALIDATION_ERROR",
        details=errors
    )


async def http_exception_handler(
    request: Request,
    exc: StarletteHTTPException
):

    try:

        code = HTTPStatus(exc.status_code).name

    except ValueError:

        code = "HTTP_ERROR"

    message = (
        exc.detail
        if isinstance(exc.detail, str)
        and exc.status_code < 500
        else "Request could not be completed"
    )

    return build_error_response(
        request=request,
        status_code=exc.status_code,
        message=message,
        code=code,
        headers=exc.headers
    )


async def unexpected_exception_handler(
    request: Request,
    exc: Exception
):

    logger.error(
        "Unexpected server error | request_id=%s",
        getattr(request.state, "request_id", None),
        exc_info=exc
    )

    return build_error_response(
        request=request,
        status_code=500,
        message="An unexpected server error occurred",
        code="INTERNAL_SERVER_ERROR"
    )


def register_exception_handlers(app: FastAPI):

    app.add_exception_handler(
        AppException,
        app_exception_handler
    )

    app.add_exception_handler(
        RequestValidationError,
        validation_exception_handler
    )

    app.add_exception_handler(
        StarletteHTTPException,
        http_exception_handler
    )

    app.add_exception_handler(
        Exception,
        unexpected_exception_handler
    )