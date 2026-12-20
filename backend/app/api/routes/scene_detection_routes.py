from fastapi import (
    APIRouter,
    BackgroundTasks,
    Request,
    status
)

from app.schemas.response import (
    APIResponse
)

from app.schemas.scene_detection import (
    SceneDetectionRequest,
    SceneDetectionStatus,
    SceneTimeline
)

from app.services.scene_pipeline_service import (
    scene_pipeline_service
)

from app.utils.object_id import (
    to_object_id
)

from app.utils.response import (
    success_response
)


router = APIRouter(

    prefix="/scenes",

    tags=["Scene Detection"]
)


@router.post(

    "/{video_id}/detect",

    status_code=(
        status.HTTP_202_ACCEPTED
    ),

    response_model=(
        APIResponse[SceneDetectionStatus]
    ),

    summary="Start scene detection"
)
async def detect_scenes(

    video_id: str,

    payload: SceneDetectionRequest,

    request: Request,

    background_tasks: BackgroundTasks
):

    video_id = str(
        to_object_id(video_id)
    )

    data, path, video = (
        await scene_pipeline_service.start(

            video_id,

            payload
        )
    )

    background_tasks.add_task(

        scene_pipeline_service.run,

        video_id,

        data.run_id,

        path,

        video,

        data.threshold,

        data.min_scene_seconds
    )

    return success_response(

        request=request,

        message="Scene detection accepted",

        data=data
    )


@router.get(

    "/{video_id}/status",

    response_model=(
        APIResponse[SceneDetectionStatus]
    ),

    summary="Retrieve scene detection status"
)
async def get_scene_status(

    video_id: str,

    request: Request
):

    video_id = str(
        to_object_id(video_id)
    )

    data = await scene_pipeline_service.status(
        video_id
    )

    return success_response(

        request=request,

        message="Scene status retrieved",

        data=data
    )


@router.get(

    "/{video_id}",

    response_model=(
        APIResponse[SceneTimeline]
    ),

    summary="Retrieve detected scene timeline"
)
async def get_scene_timeline(

    video_id: str,

    request: Request
):

    video_id = str(
        to_object_id(video_id)
    )

    data = await scene_pipeline_service.timeline(
        video_id
    )

    return success_response(

        request=request,

        message="Scene timeline retrieved",

        data=data
    )