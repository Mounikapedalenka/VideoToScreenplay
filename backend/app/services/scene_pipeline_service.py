import asyncio

from pymongo.errors import PyMongoError

from app.config.logging import logger

from app.config.settings import settings

from app.core.exceptions import (
    ConflictException,
    ServiceUnavailableException
)

from app.repositories.scene_detection_repository import (
    scene_detection_repository
)

from app.schemas.scene_detection import (
    DetectedShot,
    SceneDetectionStatus,
    SceneTimeline
)

from app.services.scene_detection_service import (
    scene_detection_service,
    SceneDetectionError
)

from app.services.video_service import (
    video_service
)


class ScenePipelineService:

    def __init__(self):

        # Allow one Stage 6 detection worker
        # at a time in the local backend.

        self._worker = asyncio.Semaphore(1)

    async def start(
        self,
        video_id,
        payload
    ):

        video, path = (
            await video_service.get_video_file(
                video_id
            )
        )

        if not video.get(
            "metadata_verified"
        ):

            raise ConflictException(
                "Upload and validate an "
                "actual MP4 first"
            )

        threshold = (

            payload.threshold

            if payload.threshold is not None

            else settings.SCENE_THRESHOLD
        )

        minimum = (

            payload.min_scene_seconds

            if payload.min_scene_seconds
            is not None

            else settings.SCENE_MIN_SECONDS
        )

        state = (
            await scene_detection_repository.claim(

                video_id,

                threshold,

                minimum
            )
        )

        response = SceneDetectionStatus(

            video_id=video_id,

            **state
        )

        return response, path, video

    async def run(
        self,

        video_id,

        run_id,

        path,

        video,

        threshold,

        minimum
    ):

        async with self._worker:

            try:

                # Phase 1 - Start detection.

                await scene_detection_repository.mark(

                    video_id,

                    run_id,

                    {

                        "status": "running",

                        "phase": "detecting",

                        "progress": 15,

                        "message":
                            "Analyzing video for "
                            "visual shot boundaries"
                    }
                )

                logger.info(

                    "Scene detection started | "
                    "video_id=%s | run_id=%s",

                    video_id,

                    run_id
                )

                # Run CPU-intensive scene detection
                # in a worker thread.

                result, shots = (
                    await asyncio.to_thread(

                        scene_detection_service.detect,

                        path,

                        threshold,

                        minimum,

                        video["duration_seconds"],

                        video.get("total_frames"),

                        video.get("fps")
                    )
                )

                # Phase 2 - Save detected shots.

                await scene_detection_repository.mark(

                    video_id,

                    run_id,

                    {

                        "phase": "saving",

                        "progress": 85,

                        "message":
                            "Saving detected shots"
                    }
                )

                await scene_detection_repository.save_shots(

                    video_id,

                    run_id,

                    shots
                )

                # Phase 3 - Publish completed results.

                await scene_detection_repository.mark(

                    video_id,

                    run_id,

                    {

                        "status": "completed",

                        "phase": "completed",

                        "progress": 100,

                        "message":
                            "Scene detection completed",

                        "result":
                            result.model_dump()
                    }
                )

                logger.info(

                    "Scene detection completed | "
                    "video_id=%s | scenes=%s",

                    video_id,

                    result.scene_count
                )

            except asyncio.CancelledError:

                # Startup recovery will mark any
                # unfinished detection run as failed.

                raise

            except Exception as exc:

                logger.exception(

                    "Scene detection failed | "
                    "run_id=%s",

                    run_id
                )

                message = (

                    str(exc)

                    if isinstance(
                        exc,
                        SceneDetectionError
                    )

                    else (
                        "Scene detection failed; "
                        "check the backend logs"
                    )
                )

                try:

                    await scene_detection_repository.mark(

                        video_id,

                        run_id,

                        {

                            "status": "failed",

                            "phase": "failed",

                            "message": message
                        }
                    )

                except Exception:

                    logger.warning(

                        "Scene state needs "
                        "startup recovery | run_id=%s",

                        run_id
                    )

    async def status(
        self,
        video_id
    ):

        video = await video_service.get_video(
            video_id
        )

        state = video.get(
            "scene_detection"
        ) or {}

        if not state:

            return SceneDetectionStatus(

                video_id=video_id,

                status="idle",

                message=(
                    "Scene detection has not started"
                )
            )

        return SceneDetectionStatus(

            video_id=video_id,

            **state
        )

    async def timeline(
        self,
        video_id
    ):

        state = await self.status(
            video_id
        )

        if (

            state.status != "completed"

            or state.result is None

            or not state.run_id
        ):

            raise ConflictException(
                "Complete scene detection "
                "before requesting the timeline"
            )

        documents = (
            await scene_detection_repository.get_shots(

                video_id,

                state.run_id,

                state.result.scene_count + 1
            )
        )

        if (

            len(documents)

            != state.result.scene_count
        ):

            raise ConflictException(
                "Stored scene results are "
                "incomplete; check the backend"
            )

        shots = [

            DetectedShot.model_validate(
                document
            )

            for document in documents
        ]

        return SceneTimeline(

            video_id=video_id,

            result=state.result,

            items=shots
        )


scene_pipeline_service = (
    ScenePipelineService()
)


async def recover_scene_detection():

    try:

        await (
            scene_detection_repository
            .recover_interrupted()
        )

    except (
        PyMongoError,
        ServiceUnavailableException
    ):

        logger.warning(
            "Could not recover interrupted "
            "scene jobs at startup"
        )