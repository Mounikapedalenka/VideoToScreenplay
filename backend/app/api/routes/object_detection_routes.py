from fastapi import (
    APIRouter,
    BackgroundTasks,
    Request,
    status
)

from app.schemas.response import APIResponse

from app.schemas.object_detection import (
    ObjectDetectionRequest,
    ObjectDetectionStatus,
    ObjectDetectionResult
)

from app.services.object_pipeline_service import (
    object_pipeline_service
)

from app.utils.response import (
    success_response
)

router = APIRouter(
    prefix="/objects",

    tags=[
        "Object and Character Detection"
    ]
)

@router.post(
    "/{video_id}/detect",

    response_model=APIResponse[
        ObjectDetectionStatus
    ],

    status_code=status.HTTP_202_ACCEPTED,

    summary="Start YOLO and ByteTrack detection"
)
async def start_object_detection(
    request: Request,

    video_id: str,

    payload: ObjectDetectionRequest,

    background_tasks: BackgroundTasks
):

    detection_status, path, context = (
        await object_pipeline_service.start(
            video_id=video_id,

            payload=payload
        )
    )

    background_tasks.add_task(
        object_pipeline_service.run,

        video_id=detection_status.video_id,

        run_id=detection_status.run_id,

        video_path=path,

        context=context,

        confidence=detection_status.confidence
    )

    return success_response(
        request=request,

        message="Object detection started",

        data=detection_status.model_dump(
            mode="json"
        )
    )

@router.get(
    "/{video_id}/status",

    response_model=APIResponse[
        ObjectDetectionStatus
    ],

    summary="Retrieve object detection progress"
)
async def get_object_detection_status(
    request: Request,
    video_id: str
):

    data = (
        await object_pipeline_service.get_status(
            video_id
        )
    )

    return success_response(
        request=request,

        message="Object detection status retrieved",

        data=data.model_dump(
            mode="json"
        )
    )

@router.get(
    "/{video_id}",

    response_model=APIResponse[
        ObjectDetectionResult
    ],

    summary="Retrieve objects and character tracks"
)
async def get_object_detection_result(
    request: Request,

    video_id: str
):

    data = (
        await object_pipeline_service.get_result(
            video_id
        )
    )

    return success_response(
        request=request,

        message="Object detection results retrieved",

        data=data.model_dump(
            mode="json"
        )
    )