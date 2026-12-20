from typing import Any, Generic, TypeVar

from pydantic import BaseModel


T = TypeVar("T")


class APIResponse(BaseModel, Generic[T]):

    success: bool = True

    message: str

    data: T | None = None

    request_id: str | None = None


class ErrorDetails(BaseModel):

    code: str

    details: Any = None


class APIErrorResponse(BaseModel):

    success: bool = False

    message: str

    error: ErrorDetails

    request_id: str | None = None