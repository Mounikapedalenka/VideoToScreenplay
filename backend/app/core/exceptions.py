from typing import Any


class AppException(Exception):

    def __init__(
        self,
        message: str,
        status_code: int = 500,
        code: str = "APPLICATION_ERROR",
        details: Any = None
    ):

        super().__init__(message)

        self.message = message
        self.status_code = status_code
        self.code = code
        self.details = details


class BadRequestException(AppException):

    def __init__(
        self,
        message: str = "Invalid request",
        details: Any = None
    ):

        super().__init__(
            message=message,
            status_code=400,
            code="BAD_REQUEST",
            details=details
        )


class UnauthorizedException(AppException):

    def __init__(
        self,
        message: str = "Authentication required"
    ):

        super().__init__(
            message=message,
            status_code=401,
            code="UNAUTHORIZED"
        )


class ForbiddenException(AppException):

    def __init__(
        self,
        message: str = "Access forbidden"
    ):

        super().__init__(
            message=message,
            status_code=403,
            code="FORBIDDEN"
        )


class NotFoundException(AppException):

    def __init__(
        self,
        message: str = "Resource not found"
    ):

        super().__init__(
            message=message,
            status_code=404,
            code="NOT_FOUND"
        )


class ConflictException(AppException):

    def __init__(
        self,
        message: str = "Resource conflict"
    ):

        super().__init__(
            message=message,
            status_code=409,
            code="CONFLICT"
        )


class FileTooLargeException(AppException):

    def __init__(
        self,
        message: str = "File size exceeds allowed limit"
    ):

        super().__init__(
            message=message,
            status_code=413,
            code="FILE_TOO_LARGE"
        )


class UnsupportedMediaException(AppException):

    def __init__(
        self,
        message: str = "Unsupported media type"
    ):

        super().__init__(
            message=message,
            status_code=415,
            code="UNSUPPORTED_MEDIA_TYPE"
        )


class ProcessingException(AppException):

    def __init__(
        self,
        message: str = "Processing failed"
    ):

        super().__init__(
            message=message,
            status_code=500,
            code="PROCESSING_ERROR"
        )


class ServiceUnavailableException(AppException):

    def __init__(
        self,
        message: str = "Service temporarily unavailable"
    ):

        super().__init__(
            message=message,
            status_code=503,
            code="SERVICE_UNAVAILABLE"
        )