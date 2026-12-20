from fastapi import (
    APIRouter,
    BackgroundTasks,
    Request,
    status
)

from app.schemas.response import APIResponse

from app.schemas.video_understanding import (
    VideoUnderstandingRequest,
    VideoUnderstandingStatus,
    VideoUnderstandingResult
)

from app.services.understanding_pipeline_service import (
    understanding_pipeline_service
)

from app.utils.response import (
    success_response
)

router = APIRouter(
    prefix="/understanding",

    tags=[
        "Video Understanding"
    ]
)

@router.post(
    "/{video_id}/start",

    response_model=APIResponse[
        VideoUnderstandingStatus
    ],

    status_code=status.HTTP_202_ACCEPTED,

    summary="Start VLM video understanding"
)
async def start_video_understanding(
    request: Request,

    video_id: str,

    payload: VideoUnderstandingRequest,

    background_tasks: BackgroundTasks
):

    processing_status, path, context = (
        await understanding_pipeline_service.start(
            video_id=video_id,

            payload=payload
        )
    )

    background_tasks.add_task(
        understanding_pipeline_service.run,

        video_id=processing_status.video_id,

        run_id=processing_status.run_id,

        video_path=path,

        context=context,

        frames_per_scene=(
            processing_status.frames_per_scene
        )
    )

    return success_response(
        request=request,

        message="Video understanding started",

        data=processing_status.model_dump(
            mode="json"
        )
    )

@router.get(
    "/{video_id}/status",

    response_model=APIResponse[
        VideoUnderstandingStatus
    ],

    summary="Retrieve video understanding status"
)
async def get_video_understanding_status(
    request: Request,

    video_id: str
):

    data = (
        await understanding_pipeline_service
        .get_status(video_id)
    )

    return success_response(
        request=request,

        message=(
            "Video understanding status retrieved"
        ),

        data=data.model_dump(
            mode="json"
        )
    )

@router.get(
    "/{video_id}",

    response_model=APIResponse[
        VideoUnderstandingResult
    ],

    summary="Retrieve scene descriptions and actions"
)
async def get_video_understanding_result(
    request: Request,

    video_id: str
):

    data = (
        await understanding_pipeline_service
        .get_result(video_id)
    )

    return success_response(
        request=request,

        message=(
            "Video understanding results retrieved"
        ),

        data=data.model_dump(
            mode="json"
        )
    )