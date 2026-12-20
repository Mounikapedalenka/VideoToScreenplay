from fastapi import APIRouter, Request

from app.schemas.response import APIResponse

from app.schemas.system import (
    SystemInfo,
    StorageInfo,
    VideoMetadataInput,
    VideoMetadataResult
)

from app.services.system_service import system_service

from app.utils.response import success_response


router = APIRouter(
    prefix="/system",
    tags=["System"]
)


@router.get(
    "/info",
    response_model=APIResponse[SystemInfo],
    summary="Get application information"
)
async def get_system_info(request: Request):

    data = system_service.get_system_info()

    return success_response(
        request=request,
        message="System information retrieved",
        data=data
    )


@router.get(
    "/storage",
    response_model=APIResponse[StorageInfo],
    summary="Check storage initialization"
)
async def get_storage_info(request: Request):

    data = system_service.get_storage_info()

    return success_response(
        request=request,
        message="Storage information retrieved",
        data=data
    )


@router.post(
    "/validate-video",
    response_model=APIResponse[VideoMetadataResult],
    summary="Validate proposed video metadata"
)
async def validate_video(
    request: Request,
    metadata: VideoMetadataInput
):

    data = system_service.validate_video_metadata(
        metadata
    )

    return success_response(
        request=request,
        message="Video metadata is valid",
        data=data
    )