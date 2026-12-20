import asyncio

from threading import Event

from fastapi import HTTPException

from pydantic import ValidationError

from app.config.settings import settings

from app.config.logging import logger

from app.utils.object_id import to_object_id

from app.schemas.scene_integration import (
    SceneIntegrationResult
)

from app.schemas.screenplay_generation import (
    ScreenplayGenerationRequest,
    ScreenplayGenerationStatus,
    ScreenplayGenerationResult
)

from app.services.scene_integration_service import (
    scene_integration_service
)

from app.services.screenplay_generation_service import (
    screenplay_generation_service
)

from app.repositories.screenplay_generation_repository import (
    screenplay_generation_repository
)

ACTIVE_STATES = {
    "pending",
    "running"
}

class ScreenplayPipelineService:

    def __init__(self):

        self.semaphore = asyncio.Semaphore(1)

    async def start(
        self,
        video_id: str,
        payload: ScreenplayGenerationRequest
    ):

        video_id = str(
            to_object_id(video_id)
        )

        integration = (
            await scene_integration_service.get_result(
                video_id
            )
        )

        state = (
            await screenplay_generation_repository.claim(
                video_id=video_id,

                integration_run_id=(
                    integration.integration_run_id
                ),

                model_name=settings.SCREENPLAY_LLM_MODEL,

                title_override=payload.title_override
            )
        )

        processing_status = (
            ScreenplayGenerationStatus(
                video_id=video_id,

                **{
                    key: value

                    for key, value in state.items()

                    if key not in {
                        "_id",

                        "created_at",

                        "result",

                        "title_override"
                    }
                }
            )
        )

        return (
            processing_status,

            integration
        )

    async def run(
        self,
        video_id: str,
        run_id: str,
        integration: SceneIntegrationResult,
        title_override: str | None
    ):

        stop_event = Event()

        async def mark_or_raise(fields):

            updated = (
                await screenplay_generation_repository.mark(
                    video_id=video_id,

                    run_id=run_id,

                    fields=fields
                )
            )

            if not updated:

                raise RuntimeError(
                    "Screenplay generation job "
                    "is no longer active"
                )

        try:

            async with self.semaphore:

                await mark_or_raise(
                    {
                        "status": "running",

                        "progress": 5,

                        "phase": "starting",

                        "message": (
                            "Starting screenplay generation"
                        )
                    }
                )

                loop = asyncio.get_running_loop()

                def report_progress(
                    progress,
                    phase,
                    message
                ):

                    if stop_event.is_set():

                        raise RuntimeError(
                            "Screenplay generation cancelled"
                        )

                    future = (
                        asyncio.run_coroutine_threadsafe(
                            mark_or_raise(
                                {
                                    "progress": progress,

                                    "phase": phase,

                                    "message": message
                                }
                            ),

                            loop
                        )
                    )

                    try:

                        future.result(
                            timeout=15
                        )

                    except BaseException:

                        future.cancel()

                        raise

                result = await asyncio.to_thread(
                    screenplay_generation_service
                    .generate_screenplay,

                    integration=integration,

                    generation_run_id=run_id,

                    title_override=title_override,

                    progress_callback=report_progress,

                    stop_event=stop_event
                )

                source_status = (
                    await scene_integration_service
                    .get_status(video_id)
                )

                if (
                    source_status.status != "completed"

                    or source_status.integration_run_id
                    != integration.integration_run_id
                ):

                    raise RuntimeError(
                        "Integrated scene data changed "
                        "during screenplay generation"
                    )

                await mark_or_raise(
                    {
                        "progress": 95,

                        "phase": "saving",

                        "message": (
                            "Saving generated screenplay draft"
                        )
                    }
                )

                completed = (
                    await screenplay_generation_repository
                    .complete(
                        video_id=video_id,

                        run_id=run_id,

                        result=result.model_dump(
                            mode="python"
                        )
                    )
                )

                if not completed:

                    raise RuntimeError(
                        "Unable to publish screenplay draft"
                    )

                logger.info(
                    "Screenplay generation completed | "
                    "video=%s | scenes=%s | dialogue=%s",

                    video_id,

                    result.summary.scene_count,

                    result.summary.dialogue_block_count
                )

        except asyncio.CancelledError:

            logger.warning(
                "Screenplay generation cancelled | video=%s",

                video_id
            )

            raise

        except Exception as exc:

            logger.exception(
                "Screenplay generation failed | video=%s",

                video_id
            )

            if isinstance(exc, TimeoutError):

                error_message = (
                    "Screenplay generation exceeded "
                    "its time limit."
                )

            else:

                error_message = (
                    "Screenplay generation failed. "
                    "Check the backend application log."
                )

            try:

                await screenplay_generation_repository.mark(
                    video_id=video_id,

                    run_id=run_id,

                    fields={
                        "status": "failed",

                        "phase": "failed",

                        "message": (
                            "Screenplay generation failed"
                        ),

                        "error_message": error_message
                    }
                )

            except Exception:

                logger.exception(
                    "Unable to save screenplay generation error"
                )

        finally:

            stop_event.set()

    async def get_status(
        self,
        video_id: str
    ):

        video_id = str(
            to_object_id(video_id)
        )

        integration_status = (
            await scene_integration_service.get_status(
                video_id
            )
        )

        if integration_status.status != "completed":

            return ScreenplayGenerationStatus(
                video_id=video_id,

                status="blocked",

                can_start=False,

                message=(
                    "Complete Stage 10 scene integration "
                    "before generating a screenplay"
                )
            )

        state = (
            await screenplay_generation_repository
            .get_state(video_id)
        )

        if state is None:

            return ScreenplayGenerationStatus(
                video_id=video_id,

                integration_run_id=(
                    integration_status.integration_run_id
                ),

                status="ready",

                can_start=True,

                message=(
                    "Integrated scene data is ready "
                    "for screenplay generation"
                )
            )

        state_status = state.get(
            "status"
        )

        if (
            state.get("integration_run_id")
            != integration_status.integration_run_id

            and state_status not in ACTIVE_STATES
        ):

            return ScreenplayGenerationStatus(
                video_id=video_id,

                integration_run_id=(
                    integration_status.integration_run_id
                ),

                status="outdated",

                can_start=True,

                message=(
                    "Integrated data changed. "
                    "Generate a new screenplay draft."
                )
            )

        fields = {

            key: value

            for key, value in state.items()

            if key not in {
                "_id",

                "created_at",

                "result",

                "title_override",

                "can_start"
            }
        }

        return ScreenplayGenerationStatus(
            video_id=video_id,

            can_start=(
                state_status == "failed"
            ),

            **fields
        )

    async def get_result(
        self,
        video_id: str
    ):

        video_id = str(
            to_object_id(video_id)
        )

        integration_status = (
            await scene_integration_service.get_status(
                video_id
            )
        )

        state = (
            await screenplay_generation_repository
            .get_state(
                video_id,

                include_result=True
            )
        )

        if (
            state is None

            or state.get("status") != "completed"
        ):

            raise HTTPException(
                status_code=409,

                detail=(
                    "Screenplay generation has not completed"
                )
            )

        if (
            integration_status.status != "completed"

            or state.get("integration_run_id")
            != integration_status.integration_run_id
        ):

            raise HTTPException(
                status_code=409,

                detail="Screenplay draft is outdated"
            )

        try:

            result = (
                ScreenplayGenerationResult.model_validate(
                    state["result"]
                )
            )

        except (
            ValidationError,
            KeyError
        ) as exc:

            logger.exception(
                "Stored screenplay draft is invalid | video=%s",

                video_id
            )

            raise HTTPException(
                status_code=500,

                detail="Stored screenplay draft is invalid"
            ) from exc

        if (
            result.video_id != video_id

            or result.generation_run_id
            != state.get("run_id")

            or result.integration_run_id
            != integration_status.integration_run_id
        ):

            raise HTTPException(
                status_code=409,

                detail="Screenplay source lineage mismatch"
            )

        return result

screenplay_pipeline_service = (
    ScreenplayPipelineService()
)

async def recover_screenplay_generation():

    try:

        count = (
            await screenplay_generation_repository
            .recover_interrupted()
        )

        if count:

            logger.warning(
                "Recovered %s interrupted "
                "screenplay generation jobs",

                count
            )

    except Exception:

        logger.exception(
            "Unable to recover interrupted "
            "screenplay generation jobs"
        )