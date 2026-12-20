from fastapi import (
    APIRouter,
    Request
)

from fastapi.responses import Response

from app.schemas.response import APIResponse

from app.schemas.scene_integration import (
    SceneIntegrationStatus,
    SceneIntegrationResult
)

from app.services.scene_integration_service import (
    scene_integration_service
)

from app.utils.response import (
    success_response
)


router = APIRouter(
    prefix="/integration",

    tags=[
        "Scene Information Integration"
    ]
)


@router.post(
    "/{video_id}/build",

    response_model=APIResponse[
        SceneIntegrationResult
    ],

    summary="Integrate scene, object, visual and audio data"
)
async def build_scene_integration(
    request: Request,

    video_id: str
):

    data = await scene_integration_service.build(
        video_id
    )

    return success_response(
        request=request,

        message="Scene integration completed",

        data=data.model_dump(
            mode="json"
        )
    )


@router.get(
    "/{video_id}/status",

    response_model=APIResponse[
        SceneIntegrationStatus
    ],

    summary="Check scene integration readiness and status"
)
async def get_scene_integration_status(
    request: Request,

    video_id: str
):

    data = (
        await scene_integration_service.get_status(
            video_id
        )
    )

    return success_response(
        request=request,

        message="Scene integration status retrieved",

        data=data.model_dump(
            mode="json"
        )
    )


@router.get(
    "/{video_id}/download",

    summary="Download integrated scene information as JSON"
)
async def download_scene_integration(
    video_id: str
):

    data = (
        await scene_integration_service.get_result(
            video_id
        )
    )

    filename = (
        f"scriptvision-{data.video_id}"
        "-scene-data.json"
    )

    return Response(
        content=data.model_dump_json(
            indent=2
        ),

        media_type="application/json",

        headers={
            "Content-Disposition": (
                f'attachment; filename="{filename}"'
            ),

            "Cache-Control": "private, no-store",

            "X-Content-Type-Options": "nosniff"
        }
    )


@router.get(
    "/{video_id}",

    response_model=APIResponse[
        SceneIntegrationResult
    ],

    summary="Retrieve integrated screenplay input data"
)
async def get_scene_integration(
    request: Request,

    video_id: str
):

    data = (
        await scene_integration_service.get_result(
            video_id
        )
    )

    return success_response(
        request=request,

        message="Integrated scene information retrieved",

        data=data.model_dump(
            mode="json"
        )
    )