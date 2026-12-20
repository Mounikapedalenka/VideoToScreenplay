from fastapi import (
    APIRouter,
    Request,
)

from fastapi.responses import Response

from app.schemas.response import APIResponse

from app.schemas.screenplay_validation import (
    ScreenplayValidationReport,
    ScreenplayValidationStatus,
)

from app.services.screenplay_validation_pipeline import (
    screenplay_validation_pipeline,
)

from app.utils.response import success_response

router = APIRouter(
    prefix="/screenplay-validation",
    tags=["Screenplay Validation"],
)

@router.post(
    "/{video_id}/validate",

    response_model=APIResponse[
        ScreenplayValidationReport
    ],

    summary="Validate generated screenplay",
)
async def validate_screenplay(
    request: Request,
    video_id: str,
):

    result = await screenplay_validation_pipeline.validate(
        video_id
    )

    return success_response(
        request=request,

        message="Screenplay validation completed",

        data=result,
    )

@router.get(
    "/{video_id}/status",

    response_model=APIResponse[
        ScreenplayValidationStatus
    ],

    summary="Get screenplay validation status",
)
async def get_validation_status(
    request: Request,
    video_id: str,
):

    result = await screenplay_validation_pipeline.get_status(
        video_id
    )

    return success_response(
        request=request,

        message="Validation status retrieved",

        data=result,
    )

@router.get(
    "/{video_id}/download",

    summary="Download screenplay validation report",
)
async def download_validation_report(
    video_id: str,
):

    result = await screenplay_validation_pipeline.get_result(
        video_id
    )

    return Response(
        content=result.model_dump_json(
            indent=2
        ),

        media_type="application/json",

        headers={
            "Content-Disposition": (
                'attachment; filename='
                '"screenplay-validation.json"'
            ),

            "Cache-Control": "private, no-store",
        },
    )

@router.get(
    "/{video_id}",

    response_model=APIResponse[
        ScreenplayValidationReport
    ],

    summary="Get screenplay validation report",
)
async def get_validation_report(
    request: Request,
    video_id: str,
):

    result = await screenplay_validation_pipeline.get_result(
        video_id
    )

    return success_response(
        request=request,

        message="Validation report retrieved",

        data=result,
    )