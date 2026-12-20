from fastapi import (
    APIRouter,
    BackgroundTasks,
    Request,
    status
)

from app.schemas.response import APIResponse

from app.schemas.audio_processing import (
    AudioProcessingRequest,
    AudioProcessingStatus,
    AudioProcessingResult
)

from app.services.audio_pipeline_service import (
    audio_pipeline_service
)

from app.utils.response import (
    success_response
)

router = APIRouter(
    prefix="/audio",

    tags=[
        "Audio Processing"
    ]
)

@router.post(
    "/{video_id}/start",

    response_model=APIResponse[
        AudioProcessingStatus
    ],

    status_code=status.HTTP_202_ACCEPTED,

    summary="Extract and transcribe video audio"
)
async def start_audio_processing(
    request: Request,

    video_id: str,

    payload: AudioProcessingRequest,

    background_tasks: BackgroundTasks
):

    processing_status, path, context = (
        await audio_pipeline_service.start(
            video_id=video_id,

            payload=payload
        )
    )

    background_tasks.add_task(
        audio_pipeline_service.run,

        video_id=processing_status.video_id,

        run_id=processing_status.run_id,

        video_path=path,

        context=context,

        language=processing_status.requested_language
    )

    return success_response(
        request=request,

        message="Audio processing started",

        data=processing_status.model_dump(
            mode="json"
        )
    )

@router.get(
    "/{video_id}/status",

    response_model=APIResponse[
        AudioProcessingStatus
    ],

    summary="Retrieve audio processing progress"
)
async def get_audio_processing_status(
    request: Request,

    video_id: str
):

    data = (
        await audio_pipeline_service.get_status(
            video_id
        )
    )

    return success_response(
        request=request,

        message="Audio processing status retrieved",

        data=data.model_dump(
            mode="json"
        )
    )

@router.get(
    "/{video_id}",

    response_model=APIResponse[
        AudioProcessingResult
    ],

    summary="Retrieve transcript and scene dialogue"
)
async def get_audio_processing_result(
    request: Request,

    video_id: str
):

    data = (
        await audio_pipeline_service.get_result(
            video_id
        )
    )

    return success_response(
        request=request,

        message="Audio processing results retrieved",

        data=data.model_dump(
            mode="json"
        )
    )