from fastapi import (
    APIRouter,
    Request,
    Query,
    UploadFile,
    File,
    Form,
    status
)
from app.core.guest_access import get_guest_id
from fastapi.responses import FileResponse

from app.models.enums import VideoStatus

from app.schemas.response import APIResponse

from app.schemas.video import (
    VideoCreate,
    VideoUpdate,
    VideoResponse,
    VideoListResponse,
    VideoDeleteResponse
)

from app.services.video_service import video_service

from app.services.upload_service import upload_service

from app.utils.response import success_response

router = APIRouter(
    prefix="/videos",
    tags=["Videos"]
)

@router.post(
    "/upload",

    response_model=APIResponse[VideoResponse],

    status_code=status.HTTP_201_CREATED,

    summary="Upload an actual MP4 video"
)
async def upload_video(
    request: Request,

    title: str = Form(
        ...,
        min_length=1,
        max_length=150
    ),

    file: UploadFile = File(...)
):

    data = await upload_service.upload_video(
        title=title,
        upload=file,
        owner_id=get_guest_id(request)
    )

    return success_response(
        request=request,

        message="Video uploaded successfully",

        data=data
    )

@router.post(
    "",

    response_model=APIResponse[VideoResponse],

    status_code=status.HTTP_201_CREATED,

    summary="Register metadata only",

    deprecated=True
)
async def create_video(
    request: Request,
    payload: VideoCreate
):

    data = await video_service.create_video(
        payload
    )

    return success_response(
        request=request,

        message="Video metadata registered",

        data=data
    )

@router.get(
    "",

    response_model=APIResponse[VideoListResponse]
)
async def get_videos(
    request: Request,

    page: int = Query(
        default=1,
        ge=1
    ),

    limit: int = Query(
        default=10,
        ge=1,
        le=100
    ),

    status: VideoStatus | None = None
):

    data = await video_service.get_videos(
        page=page,

        limit=limit,

        status=status,
        owner_id=get_guest_id(request)
    )

    return success_response(
        request=request,

        message="Videos retrieved successfully",

        data=data
    )

@router.get(
    "/{video_id}/stream",

    summary="Stream an uploaded video",

    response_class=FileResponse
)
async def stream_video(video_id: str):

    video, path = (
        await video_service.get_video_file(
            video_id
        )
    )

    return FileResponse(
        path=path,

        media_type="video/mp4",

        headers={
            "Content-Disposition": "inline",

            "Cache-Control": "private, no-store",

            "X-Content-Type-Options": "nosniff"
        }
    )

@router.get(
    "/{video_id}/download",

    summary="Download original video",

    response_class=FileResponse
)
async def download_video(video_id: str):

    video, path = (
        await video_service.get_video_file(
            video_id
        )
    )

    return FileResponse(
        path=path,

        media_type="video/mp4",

        filename=video["original_filename"],

        content_disposition_type="attachment",

        headers={
            "Cache-Control": "private, no-store",

            "X-Content-Type-Options": "nosniff"
        }
    )

@router.get(
    "/{video_id}",

    response_model=APIResponse[VideoResponse]
)
async def get_video(
    request: Request,
    video_id: str
):

    data = await video_service.get_video(
        video_id
    )

    return success_response(
        request=request,

        message="Video retrieved successfully",

        data=data
    )

@router.patch(
    "/{video_id}",

    response_model=APIResponse[VideoResponse]
)
async def update_video(
    request: Request,

    video_id: str,

    payload: VideoUpdate
):

    data = await video_service.update_video(
        video_id,

        payload
    )

    return success_response(
        request=request,

        message="Video updated successfully",

        data=data
    )

@router.delete(
    "/{video_id}",

    response_model=APIResponse[VideoDeleteResponse]
)
async def delete_video(
    request: Request,

    video_id: str
):

    data = await video_service.delete_video(
        video_id
    )

    return success_response(
        request=request,

        message="Video deleted successfully",

        data=data
    )