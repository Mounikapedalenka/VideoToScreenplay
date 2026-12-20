from fastapi import APIRouter, Request

from app.schemas.database import DatabaseHealth

from app.schemas.response import APIResponse

from app.services.database_service import (
    database_service
)

from app.utils.response import success_response

router = APIRouter(
    prefix="/database",
    tags=["Database"]
)

@router.get(
    "/health",
    response_model=APIResponse[DatabaseHealth],
    summary="Check MongoDB connectivity"
)
async def database_health(request: Request):

    data = await database_service.get_health()

    return success_response(
        request=request,
        message="Database is connected",
        data=data
    )