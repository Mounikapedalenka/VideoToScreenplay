from fastapi import APIRouter, Request

from app.schemas.health import HealthData

from app.schemas.response import APIResponse

from app.services.health_service import health_service

from app.utils.response import success_response


router = APIRouter(
    tags=["Health"]
)


@router.get(
    "/health",
    response_model=APIResponse[HealthData],
    summary="Check backend health"
)
async def health_check(request: Request):

    data = health_service.get_health()

    return success_response(
        request=request,
        message="Backend is running successfully",
        data=data
    )