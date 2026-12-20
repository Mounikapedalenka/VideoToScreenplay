import asyncio

from pathlib import Path
from threading import Event

from fastapi import HTTPException

from app.config.settings import settings
from app.config.logging import logger

from app.utils.object_id import to_object_id

from app.services.video_service import (
    video_service
)

from app.services.object_detection_service import (
    object_detection_service
)

from app.services.video_understanding_service import (
    video_understanding_service
)

from app.repositories.video_understanding_repository import (
    video_understanding_repository
)

from app.schemas.video_understanding import (
    VideoUnderstandingRequest,
    VideoUnderstandingStatus,
    VideoUnderstandingResult
)


class UnderstandingPipelineService:

    def __init__(self):

        # Run only one VLM inference job at a time.
        self.semaphore = asyncio.Semaphore(1)

    async def start(
        self,
        video_id: str,
        payload: VideoUnderstandingRequest
    ):

        video_id = str(
            to_object_id(video_id)
        )

        video, path = (
            await video_service.get_video_file(
                video_id
            )
        )

        if not video.get(
            "metadata_verified",
            False
        ):

            raise HTTPException(
                status_code=409,
                detail=(
                    "Video metadata is not verified"
                )
            )

        context = (
            await video_understanding_repository
            .get_context(video_id)
        )

        frames_per_scene = (
            payload.frames_per_scene
            if payload.frames_per_scene is not None
            else settings.VLM_FRAMES_PER_SCENE
        )

        try:

            context["fps"] = float(
                context["fps"]
            )

            context["expected_frames"] = int(
                context["expected_frames"]
            )

            object_detection_service.validate_scenes(
                context["scenes"],
                context["expected_frames"],
                context["fps"]
            )

        except (
            ValueError,
            TypeError,
            KeyError
        ) as exc:

            raise HTTPException(
                status_code=422,
                detail=(
                    "Invalid scene metadata for "
                    "video understanding"
                )
            ) from exc

        state = (
            await video_understanding_repository.claim(
                video_id=video_id,
                context=context,
                frames_per_scene=frames_per_scene,
                model_name=settings.VLM_MODEL_NAME
            )
        )

        return (
            VideoUnderstandingStatus(
                video_id=video_id,
                **state
            ),
            Path(path),
            context
        )

    async def run(
        self,
        video_id: str,
        run_id: str,
        video_path: Path,
        context: dict,
        frames_per_scene: int
    ):

        stop_event = Event()

        async def mark_or_raise(fields):

            updated = (
                await video_understanding_repository.mark(
                    video_id=video_id,
                    run_id=run_id,
                    fields=fields
                )
            )

            if not updated:

                raise RuntimeError(
                    "Understanding job is no longer active"
                )

        try:

            async with self.semaphore:

                await mark_or_raise(
                    {
                        "status": "running",
                        "progress": 5,
                        "phase": "loading_model",
                        "message": (
                            "Loading pretrained VLM"
                        )
                    }
                )

                loop = (
                    asyncio.get_running_loop()
                )

                def report_progress(progress):

                    if stop_event.is_set():

                        raise RuntimeError(
                            "Processing cancelled"
                        )

                    future = (
                        asyncio.run_coroutine_threadsafe(
                            mark_or_raise(
                                {
                                    "progress": min(
                                        progress,
                                        90
                                    ),
                                    "phase": "analyzing",
                                    "message": (
                                        "Understanding video scenes"
                                    )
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
                    video_understanding_service.analyze_video,
                    video_id=video_id,
                    video_path=video_path,
                    context=context,
                    frames_per_scene=frames_per_scene,
                    progress_callback=report_progress,
                    stop_event=stop_event
                )

                # -----------------------------------------
                # Validate VLM output before completion
                # -----------------------------------------

                if result.summary.parsed_scene_count == 0:

                    logger.warning(
                        "VLM returned no usable scene "
                        "descriptions | video=%s",
                        video_id
                    )

                    await mark_or_raise(
                        {
                            "status": "failed",
                            "progress": 90,
                            "phase": "invalid_model_output",
                            "message": (
                                "No usable visual "
                                "descriptions generated"
                            ),
                            "error_message": (
                                "The AI model could not "
                                "generate a usable scene "
                                "description. Please retry."
                            ),
                            "summary": (
                                result.summary.model_dump(
                                    mode="python"
                                )
                            ),
                            "result": (
                                result.model_dump(
                                    mode="python"
                                )
                            )
                        }
                    )

                    return

                # -----------------------------------------
                # Save valid understanding results
                # -----------------------------------------

                await mark_or_raise(
                    {
                        "progress": 95,
                        "phase": "saving",
                        "message": (
                            "Saving video understanding results"
                        )
                    }
                )

                completed = (
                    await video_understanding_repository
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
                        "Unable to publish understanding result"
                    )

                logger.info(
                    "Video understanding completed | "
                    "video=%s | scenes=%s | parsed=%s",
                    video_id,
                    result.summary.scene_count,
                    result.summary.parsed_scene_count
                )

        except asyncio.CancelledError:

            logger.warning(
                "Video understanding cancelled | video=%s",
                video_id
            )

            raise

        except Exception as exc:

            logger.exception(
                "Video understanding failed | video=%s",
                video_id
            )

            if isinstance(exc, TimeoutError):

                error_message = (
                    "Video understanding exceeded "
                    "its time limit."
                )

            else:

                error_message = (
                    "Video understanding failed. "
                    "Check the backend application log."
                )

            try:

                await video_understanding_repository.mark(
                    video_id=video_id,
                    run_id=run_id,
                    fields={
                        "status": "failed",
                        "phase": "failed",
                        "message": (
                            "Video understanding failed"
                        ),
                        "error_message": error_message
                    }
                )

            except Exception:

                logger.exception(
                    "Unable to save understanding failure"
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

        video = (
            await video_understanding_repository
            .get_video_state(video_id)
        )

        state = video.get(
            "video_understanding"
        )

        if not state:

            return VideoUnderstandingStatus(
                video_id=video_id
            )

        return VideoUnderstandingStatus(
            video_id=video_id,
            **{
                key: value
                for key, value in state.items()
                if key != "result"
            }
        )

    async def get_result(
        self,
        video_id: str
    ):

        video_id = str(
            to_object_id(video_id)
        )

        video = (
            await video_understanding_repository
            .get_video_state(video_id)
        )

        state = video.get(
            "video_understanding",
            {}
        )

        if state.get("status") != "completed":

            raise HTTPException(
                status_code=409,
                detail=(
                    "Video understanding is not completed"
                )
            )

        scene_state = video.get(
            "scene_detection",
            {}
        )

        object_state = video.get(
            "object_detection",
            {}
        )

        if (
            scene_state.get("status")
            != "completed"
            or object_state.get("status")
            != "completed"
            or state.get("scene_run_id")
            != scene_state.get("run_id")
            or state.get("object_run_id")
            != object_state.get("run_id")
        ):

            raise HTTPException(
                status_code=409,
                detail=(
                    "Video understanding result is outdated"
                )
            )

        result = state.get(
            "result"
        )

        if not result:

            raise HTTPException(
                status_code=500,
                detail=(
                    "Video understanding result missing"
                )
            )

        return (
            VideoUnderstandingResult
            .model_validate(result)
        )


understanding_pipeline_service = (
    UnderstandingPipelineService()
)


async def recover_video_understanding():

    try:

        count = (
            await video_understanding_repository
            .recover_interrupted()
        )

        if count:

            logger.warning(
                "Recovered %s interrupted "
                "video understanding jobs",
                count
            )

    except Exception:

        logger.exception(
            "Unable to recover interrupted "
            "video understanding jobs"
        )