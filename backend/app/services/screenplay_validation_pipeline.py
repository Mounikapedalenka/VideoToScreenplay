import asyncio
import hashlib

from dataclasses import dataclass

from bson import json_util

from fastapi import HTTPException

from app.config.logging import logger

from app.utils.object_id import to_object_id

from app.schemas.scene_integration import (
    SceneIntegrationResult,
)

from app.schemas.screenplay_validation import (
    ScreenplayValidationStatus,
)

from app.repositories.screenplay_validation_repository import (
    screenplay_validation_repository,
)

from app.services.scene_integration_service import (
    scene_integration_service,
)

from app.services.screenplay_validation_service import (
    screenplay_validation_service,
)

VALIDATOR_VERSION = "1.0"

@dataclass(frozen=True)
class ValidationContext:

    integration: SceneIntegrationResult

    draft_document: dict

    source_fingerprint: str

def build_source_fingerprint(
    integration: SceneIntegrationResult,
    draft_document: dict,
):

    payload = {
        "validator_version": VALIDATOR_VERSION,

        "integration": integration.model_dump(
            mode="json"
        ),

        "generation_run_id":
            draft_document.get("run_id"),

        "integration_run_id":
            draft_document.get("integration_run_id"),

        "title_override":
            draft_document.get("title_override"),

        "model_name":
            draft_document.get("model_name"),

        "screenplay":
            draft_document.get("result"),
    }

    canonical_json = json_util.dumps(
        payload,

        sort_keys=True,

        separators=(",", ":"),
    )

    return hashlib.sha256(
        canonical_json.encode("utf-8")
    ).hexdigest()

class ScreenplayValidationPipeline:

    async def get_context(
        self,
        video_id: str,
    ):

        video_id = str(
            to_object_id(video_id)
        )

        # Retrieve the current Stage 10 result.
        # This service already checks upstream versions.

        integration = (
            await scene_integration_service.get_result(
                video_id
            )
        )

        draft_document = (
            await screenplay_validation_repository.get_draft(
                video_id
            )
        )

        if draft_document is None:

            raise HTTPException(
                status_code=409,

                detail=(
                    "Complete Stage 11 screenplay "
                    "generation before running validation."
                ),
            )

        if (
            draft_document.get("status")
            != "completed"
        ):

            raise HTTPException(
                status_code=409,

                detail=(
                    "Screenplay generation "
                    "has not completed successfully."
                ),
            )

        if (
            draft_document.get("integration_run_id")
            != integration.integration_run_id
        ):

            raise HTTPException(
                status_code=409,

                detail=(
                    "The screenplay is outdated. "
                    "Regenerate it using the current "
                    "integrated scene information."
                ),
            )

        if not isinstance(
            draft_document.get("run_id"),
            str,
        ) or not draft_document["run_id"]:

            raise HTTPException(
                status_code=409,

                detail=(
                    "Screenplay generation "
                    "run information is missing."
                ),
            )

        source_fingerprint = (
            build_source_fingerprint(
                integration,
                draft_document,
            )
        )

        return ValidationContext(
            integration=integration,

            draft_document=draft_document,

            source_fingerprint=source_fingerprint,
        )

    async def get_status(
        self,
        video_id: str,
    ):

        video_id = str(
            to_object_id(video_id)
        )

        try:

            context = await self.get_context(
                video_id
            )

        except HTTPException as exc:

            if exc.status_code not in (
                404,
                409,
            ):

                raise

            return ScreenplayValidationStatus(
                video_id=video_id,

                status="blocked",

                can_validate=False,

                message=(
                    exc.detail

                    if isinstance(
                        exc.detail,
                        str,
                    )

                    else (
                        "Complete the previous "
                        "processing stages first."
                    )
                ),
            )

        report = (
            await screenplay_validation_repository.get_report(
                context.source_fingerprint
            )
        )

        common_data = {
            "video_id": video_id,

            "generation_run_id":
                context.draft_document["run_id"],

            "integration_run_id":
                context.integration.integration_run_id,

            "source_fingerprint":
                context.source_fingerprint,
        }

        if report is not None:

            return ScreenplayValidationStatus(
                **common_data,

                status="completed",

                can_validate=False,

                outcome=report.outcome,

                summary=report.summary,

                message=(
                    "Validation completed. "
                    "Human review is still required."

                    if report.outcome
                    == "passed_with_review"

                    else (
                        "Validation detected "
                        "screenplay inconsistencies."
                    )
                ),

                updated_at=report.generated_at,
            )

        previous_exists = (
            await screenplay_validation_repository.has_previous_report(
                video_id
            )
        )

        if previous_exists:

            return ScreenplayValidationStatus(
                **common_data,

                status="outdated",

                can_validate=True,

                message=(
                    "The source screenplay has changed. "
                    "Run validation again."
                ),
            )

        return ScreenplayValidationStatus(
            **common_data,

            status="ready",

            can_validate=True,

            message=(
                "Screenplay is ready for validation."
            ),
        )

    async def validate(
        self,
        video_id: str,
    ):

        context = await self.get_context(
            video_id
        )

        existing_report = (
            await screenplay_validation_repository.get_report(
                context.source_fingerprint
            )
        )

        if existing_report is not None:

            return existing_report

        logger.info(
            "Screenplay validation started | video_id=%s",
            video_id,
        )

        # Run the synchronous validation logic in a
        # worker thread, keeping FastAPI responsive.

        report = await asyncio.to_thread(
            screenplay_validation_service.validate_screenplay,

            context.integration,

            context.draft_document,

            context.source_fingerprint,
        )

        # Ensure sources did not change while
        # validation was running.

        latest_context = await self.get_context(
            video_id
        )

        if (
            latest_context.source_fingerprint
            != context.source_fingerprint
        ):

            raise HTTPException(
                status_code=409,

                detail=(
                    "Screenplay changed during validation. "
                    "Please run validation again."
                ),
            )

        saved_report = (
            await screenplay_validation_repository.save_report(
                report
            )
        )

        logger.info(
            (
                "Screenplay validation completed | "
                "video_id=%s | outcome=%s | errors=%s"
            ),

            video_id,

            saved_report.outcome,

            saved_report.summary.error_count,
        )

        return saved_report

    async def get_result(
        self,
        video_id: str,
    ):

        context = await self.get_context(
            video_id
        )

        report = (
            await screenplay_validation_repository.get_report(
                context.source_fingerprint
            )
        )

        if report is not None:

            return report

        previous_exists = (
            await screenplay_validation_repository.has_previous_report(
                video_id
            )
        )

        if previous_exists:

            raise HTTPException(
                status_code=409,

                detail=(
                    "The previous validation report "
                    "is outdated. Run validation again."
                ),
            )

        raise HTTPException(
            status_code=404,

            detail=(
                "No validation report was found. "
                "Run screenplay validation first."
            ),
        )

screenplay_validation_pipeline = (
    ScreenplayValidationPipeline()
)