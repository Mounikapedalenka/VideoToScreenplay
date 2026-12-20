import asyncio

from pathlib import Path
from threading import Event

from fastapi import HTTPException

from app.config.settings import settings

from app.config.logging import logger

from app.utils.object_id import to_object_id

from app.repositories.audio_processing_repository import (
    audio_processing_repository
)

from app.repositories.object_detection_repository import (
    object_detection_repository
)

from app.services.object_detection_service import (
    object_detection_service
)

from app.services.video_service import (
    video_service
)

from app.services.audio_processing_service import (
    audio_processing_service
)

from app.schemas.audio_processing import (
    AudioProcessingRequest,
    AudioProcessingStatus,
    AudioProcessingResult
)

class AudioPipelineService:

    def __init__(self):

        self.semaphore = asyncio.Semaphore(1)

    async def start(
        self,
        video_id: str,
        payload: AudioProcessingRequest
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

                detail="Video metadata is not verified"
            )

        # This existing Stage 7 repository method
        # retrieves the completed Stage 6 scene context.

        context = (
            await object_detection_repository
            .get_scene_context(video_id)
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

                detail="Invalid Stage 6 scene metadata"
            ) from exc

        language = payload.language

        if language != "auto":

            from whisper.tokenizer import LANGUAGES

            if language not in LANGUAGES:

                raise HTTPException(
                    status_code=422,

                    detail="Unsupported Whisper language code"
                )

        state = (
            await audio_processing_repository.claim(
                video_id=video_id,

                scene_run_id=context["scene_run_id"],

                model_name=settings.WHISPER_MODEL_NAME,

                language=language
            )
        )

        return (
            AudioProcessingStatus(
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
        language: str
    ):

        stop_event = Event()

        async def mark_or_raise(fields):

            updated = (
                await audio_processing_repository.mark(
                    video_id=video_id,

                    run_id=run_id,

                    fields=fields
                )
            )

            if not updated:

                raise RuntimeError(
                    "Audio processing job is no longer active"
                )

        try:

            async with self.semaphore:

                await mark_or_raise(
                    {
                        "status": "running",

                        "progress": 5,

                        "phase": "starting",

                        "message": "Starting audio processing"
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
                            "Audio processing cancelled"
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
                    audio_processing_service.process_video,

                    video_id=video_id,

                    video_path=video_path,

                    context=context,

                    language=language,

                    progress_callback=report_progress,

                    stop_event=stop_event
                )

                await mark_or_raise(
                    {
                        "progress": 95,

                        "phase": "saving",

                        "message": "Saving transcript results"
                    }
                )

                completed = (
                    await audio_processing_repository.complete(
                        video_id=video_id,

                        run_id=run_id,

                        result=result.model_dump(
                            mode="python"
                        )
                    )
                )

                if not completed:

                    raise RuntimeError(
                        "Unable to save audio processing results"
                    )

                logger.info(
                    "Audio processing completed | "
                    "video=%s | audio_status=%s | segments=%s",
                    video_id,
                    result.audio_status,
                    result.summary.segment_count
                )

        except asyncio.CancelledError:

            logger.warning(
                "Audio processing cancelled | video=%s",
                video_id
            )

            raise

        except Exception as exc:

            logger.exception(
                "Audio processing failed | video=%s",
                video_id
            )

            if isinstance(exc, TimeoutError):

                error_message = (
                    "Audio processing exceeded its time limit."
                )

            else:

                error_message = (
                    "Audio processing failed. "
                    "Check the backend application log."
                )

            try:

                await audio_processing_repository.mark(
                    video_id=video_id,

                    run_id=run_id,

                    fields={
                        "status": "failed",

                        "phase": "failed",

                        "message": "Audio processing failed",

                        "error_message": error_message
                    }
                )

            except Exception:

                logger.exception(
                    "Unable to save audio processing error"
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
            await audio_processing_repository
            .get_video_state(video_id)
        )

        state = video.get(
            "audio_processing"
        )

        if not state:

            return AudioProcessingStatus(
                video_id=video_id
            )

        return AudioProcessingStatus(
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
            await audio_processing_repository
            .get_video_state(video_id)
        )

        state = video.get(
            "audio_processing",
            {}
        )

        if state.get("status") != "completed":

            raise HTTPException(
                status_code=409,

                detail="Audio processing is not completed"
            )

        scene_state = video.get(
            "scene_detection",
            {}
        )

        if (
            scene_state.get("status") != "completed"

            or scene_state.get("run_id")
            != state.get("scene_run_id")
        ):

            raise HTTPException(
                status_code=409,

                detail="Audio transcription result is outdated"
            )

        result = state.get("result")

        if not result:

            raise HTTPException(
                status_code=500,

                detail="Audio processing result missing"
            )

        return AudioProcessingResult.model_validate(
            result
        )

audio_pipeline_service = (
    AudioPipelineService()
)

async def recover_audio_processing():

    try:

        count = (
            await audio_processing_repository
            .recover_interrupted()
        )

        if count:

            logger.warning(
                "Recovered %s interrupted "
                "audio processing jobs",
                count
            )

    except Exception:

        logger.exception(
            "Unable to recover interrupted "
            "audio processing jobs"
        )