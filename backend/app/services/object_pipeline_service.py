import asyncio
from concurrent.futures import TimeoutError as FutureTimeoutError
from pathlib import Path

from threading import Event

from fastapi import HTTPException

from app.config.settings import settings

from app.config.logging import logger

from app.repositories.object_detection_repository import (
    object_detection_repository
)

from app.services.object_detection_service import (
    object_detection_service
)

from app.services.video_service import (
    video_service
)

from app.schemas.object_detection import (
    ObjectDetectionRequest,
    ObjectDetectionStatus,
    ObjectDetectionResult
)

from app.utils.object_id import to_object_id
class ProgressUpdateTimeout(RuntimeError):
    pass

class ObjectPipelineService:

    def __init__(self):

        # Only one YOLO processing task at a time.

        self.semaphore = asyncio.Semaphore(1)

    async def start(
        self,
        video_id: str,
        payload: ObjectDetectionRequest
    ):

        video_id = str(
            to_object_id(video_id)
        )

        video, video_path = (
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

        context = (
            await object_detection_repository
            .get_scene_context(video_id)
        )

        confidence = (
            payload.confidence

            if payload.confidence is not None

            else settings.OBJECT_CONFIDENCE
        )

        try:

            fps = float(
                context["fps"]
            )

            expected_frames = int(
                context["expected_frames"]
            )

            object_detection_service.validate_scenes(
                context["scenes"],
                expected_frames,
                fps
            )

        except (
            ValueError,
            TypeError,
            KeyError
        ) as exc:

            raise HTTPException(
                status_code=422,

                detail=(
                    "Stage 6 scene metadata cannot "
                    "be used for object detection"
                )
            ) from exc

        state = (
            await object_detection_repository.claim(
                video_id=video_id,

                scene_run_id=context[
                    "scene_run_id"
                ],

                confidence=confidence
            )
        )

        context["fps"] = fps

        context["expected_frames"] = (
            expected_frames
        )

        status = ObjectDetectionStatus(
            video_id=video_id,
            **state
        )

        return (
            status,
            Path(video_path),
            context
        )

    async def run(
        self,
        video_id: str,
        run_id: str,
        video_path: Path,
        context: dict,
        confidence: float
    ):

        stop_event = Event()

        async def mark_or_raise(fields):

            updated = (
                await object_detection_repository.mark(
                    video_id=video_id,

                    run_id=run_id,

                    fields=fields
                )
            )

            if not updated:

                raise RuntimeError(
                    "Object detection job is no longer active"
                )

        try:

            async with self.semaphore:

                await mark_or_raise(
                    {
                        "status": "running",

                        "progress": 10,

                        "phase": "analyzing",

                        "message": (
                            "Running YOLO and ByteTrack"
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
                                        90,
                                        progress
                                    ),

                                    "phase": "analyzing",

                                    "message": (
                                        "Analyzing video frames"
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

                    except FutureTimeoutError as exc:

                        future.cancel()

                        raise ProgressUpdateTimeout(
                                "Timed out updating object detection "
                                    "progress in MongoDB"
                    ) from exc

                    except BaseException:

                        future.cancel()

                        raise

                result = await asyncio.to_thread(
                    object_detection_service.analyze_video,

                    video_id=video_id,

                    scene_run_id=context[
                        "scene_run_id"
                    ],

                    video_path=video_path,

                    scenes=context[
                        "scenes"
                    ],

                    expected_frames=context[
                        "expected_frames"
                    ],

                    fps=context[
                        "fps"
                    ],

                    confidence=confidence,

                    progress_callback=report_progress,

                    stop_event=stop_event
                )

                await mark_or_raise(
                    {
                        "progress": 95,

                        "phase": "saving",

                        "message": (
                            "Saving object detection results"
                        )
                    }
                )

                completed = (
                    await object_detection_repository.complete(
                        video_id=video_id,

                        run_id=run_id,

                        detection_result=(
                            result.model_dump(
                                mode="python"
                            )
                        )
                    )
                )

                if not completed:

                    raise RuntimeError(
                        "Unable to publish detection results"
                    )

                logger.info(
                    "Object detection completed | "
                    "video=%s | frames=%s | tracks=%s",
                    video_id,
                    result.summary.analyzed_frames,
                    result.summary.total_character_tracks
                )

        except asyncio.CancelledError:

            logger.warning(
                "Object detection cancelled | video=%s",
                video_id
            )

            raise

        except Exception as exc:

            logger.exception(
                "Object detection failed | video=%s",
                video_id
            )

            if isinstance(exc, ProgressUpdateTimeout):

                error_message = (
                            "Object detection progress update timed out. "
        "Check database connectivity and backend load."
                )
            
            elif isinstance(exc, TimeoutError):

                error_message = (
                    "YOLO processing exceeded its time limit. "
                    "Check backend performance logs."
                )

            else:

                error_message = (
                    "Object detection failed. "
                    "Check the backend application log."
                )

            try:

                await object_detection_repository.mark(
                    video_id=video_id,

                    run_id=run_id,

                    fields={
                        "status": "failed",

                        "phase": "failed",

                        "message": (
                            "Object detection failed"
                        ),

                        "error_message": error_message
                    }
                )

            except Exception:

                logger.exception(
                    "Unable to save object detection failure"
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
            await object_detection_repository
            .get_video_state(video_id)
        )

        state = video.get(
            "object_detection"
        )

        if not state:

            return ObjectDetectionStatus(
                video_id=video_id
            )

        return ObjectDetectionStatus(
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
            await object_detection_repository
            .get_video_state(video_id)
        )

        state = video.get(
            "object_detection",
            {}
        )

        if state.get("status") != "completed":

            raise HTTPException(
                status_code=409,
                detail=(
                    "Object detection is not completed"
                )
            )

        scene_state = video.get(
            "scene_detection",
            {}
        )

        if (
            state.get("scene_run_id")
            != scene_state.get("run_id")
        ):

            raise HTTPException(
                status_code=409,
                detail="Object detection result is outdated"
            )

        result = state.get(
            "result"
        )

        if not result:

            raise HTTPException(
                status_code=500,
                detail="Object detection result missing"
            )

        return ObjectDetectionResult.model_validate(
            result
        )


object_pipeline_service = (
    ObjectPipelineService()
)


async def recover_object_detection():

    try:

        count = (
            await object_detection_repository
            .recover_interrupted()
        )

        if count:

            logger.warning(
                "Recovered %s interrupted "
                "object detection jobs",
                count
            )

    except Exception:

        logger.exception(
            "Unable to recover interrupted "
            "object detection jobs"
        )