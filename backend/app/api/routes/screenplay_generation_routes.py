from typing import Literal

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Request,
    Query,
    status
)

from fastapi.responses import Response

from app.schemas.response import APIResponse

from app.schemas.screenplay_generation import (
    ScreenplayGenerationRequest,
    ScreenplayGenerationStatus,
    ScreenplayGenerationResult
)

from app.services.screenplay_pipeline_service import (
    screenplay_pipeline_service
)

from app.utils.response import (
    success_response
)

router = APIRouter(
    prefix="/screenplay-generation",

    tags=[
        "AI Screenplay Generation"
    ]
)

@router.post(
    "/{video_id}/start",

    response_model=APIResponse[
        ScreenplayGenerationStatus
    ],

    status_code=status.HTTP_202_ACCEPTED,

    summary="Generate screenplay using a pretrained LLM"
)
async def start_screenplay_generation(
    request: Request,

    video_id: str,

    payload: ScreenplayGenerationRequest,

    background_tasks: BackgroundTasks
):

    processing_status, integration = (
        await screenplay_pipeline_service.start(
            video_id,

            payload
        )
    )

    background_tasks.add_task(
        screenplay_pipeline_service.run,

        video_id=processing_status.video_id,

        run_id=processing_status.run_id,

        integration=integration,

        title_override=payload.title_override
    )

    return success_response(
        request=request,

        message="Screenplay generation started",

        data=processing_status.model_dump(
            mode="json"
        )
    )

@router.get(
    "/{video_id}/status",

    response_model=APIResponse[
        ScreenplayGenerationStatus
    ],

    summary="Retrieve screenplay generation progress"
)
async def get_screenplay_generation_status(
    request: Request,

    video_id: str
):

    data = (
        await screenplay_pipeline_service.get_status(
            video_id
        )
    )

    return success_response(
        request=request,

        message="Screenplay generation status retrieved",

        data=data.model_dump(
            mode="json"
        )
    )

@router.get(
    "/{video_id}/download",

    summary="Download screenplay draft as TXT or JSON"
)
async def download_screenplay(
    video_id: str,

    format: Literal[
        "txt",
        "json"
    ] = Query(default="txt")
):

    data = (
        await screenplay_pipeline_service.get_result(
            video_id
        )
    )

    filename = (
        f"scriptvision-{data.video_id}"
        f"-screenplay-draft.{format}"
    )

    if format == "json":

        content = data.model_dump_json(
            indent=2
        )

        media_type = "application/json"

    else:

        content = data.screenplay_text

        media_type = "text/plain"

    return Response(
        content=content,

        media_type=media_type,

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
        ScreenplayGenerationResult
    ],

    summary="Retrieve generated screenplay draft"
)
async def get_generated_screenplay(
    request: Request,

    video_id: str
):

    data = (
        await screenplay_pipeline_service.get_result(
            video_id
        )
    )

    return success_response(
        request=request,

        message="Screenplay draft retrieved",

        data=data.model_dump(
            mode="json"
        )
    )