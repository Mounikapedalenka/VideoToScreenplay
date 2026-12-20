from bson import ObjectId

from pymongo import (
    ASCENDING,
    ReturnDocument
)

from pymongo.errors import PyMongoError

from app.config.database import get_database

from app.config.logging import logger

from app.core.exceptions import (
    ConflictException,
    ServiceUnavailableException
)

from app.models.base import utc_now

from app.utils.object_id import to_object_id


SOURCE = "pyscenedetect_stage6"


ALLOWED_VIDEO_STATUSES = [
    "uploaded",
    "preprocessed",
    "processed",
    "completed",
    "frames_extracted"
]


class SceneDetectionRepository:

    async def collections(self):

        database = await get_database()

        return (
            database.videos,
            database.scenes
        )

    @staticmethod
    def database_error(exc):

        logger.error(
            "Stage 6 database error | type=%s",
            type(exc).__name__
        )

        return ServiceUnavailableException(
            "Scene detection database unavailable"
        )

    async def claim(
        self,
        video_id,
        threshold,
        min_scene_seconds
    ):

        videos, scenes = (
            await self.collections()
        )

        video_oid = to_object_id(
            video_id
        )

        run_id = str(
            ObjectId()
        )

        now = utc_now()

        state = {

            "run_id": run_id,

            "status": "pending",

            "phase": "queued",

            "progress": 0,

            "message": "Scene detection queued",

            "threshold": threshold,

            "min_scene_seconds": (
                min_scene_seconds
            ),

            "updated_at": now
        }

        try:

            # Protect scenes created by other
            # application features.

            existing = await scenes.find_one(

                {
                    "video_id": video_oid,

                    "detection_source": {
                        "$ne": SOURCE
                    }
                },

                {
                    "_id": 1
                }
            )

            if existing is not None:

                raise ConflictException(
                    "This video already has scenes "
                    "from another pipeline"
                )

            # Atomically claim this video for
            # scene detection.

            claimed = (
                await videos.find_one_and_update(

                    {

                        "_id": video_oid,

                        "metadata_verified": True,

                        "status": {
                            "$in":
                                ALLOWED_VIDEO_STATUSES
                        },

                        "scene_detection.status": {
                            "$nin": [
                                "pending",
                                "running",
                                "completed"
                            ]
                        }
                    },

                    {
                        "$set": {

                            "scene_detection": state,

                            "updated_at": now
                        }
                    },

                    return_document=(
                        ReturnDocument.AFTER
                    )
                )
            )

            if claimed is None:

                raise ConflictException(
                    "Scene detection already "
                    "started/completed or video "
                    "is not ready"
                )

            return state

        except PyMongoError as exc:

            raise self.database_error(
                exc
            ) from None

    async def mark(
        self,
        video_id,
        run_id,
        values
    ):

        videos, _ = (
            await self.collections()
        )

        now = utc_now()

        fields = {

            f"scene_detection.{key}": value

            for key, value in values.items()
        }

        fields[
            "scene_detection.updated_at"
        ] = now

        fields["updated_at"] = now

        try:

            result = await videos.update_one(

                {

                    "_id": to_object_id(
                        video_id
                    ),

                    "scene_detection.run_id":
                        run_id,

                    "scene_detection.status": {

                        "$in": [
                            "pending",
                            "running"
                        ]
                    }
                },

                {
                    "$set": fields
                }
            )

            if result.matched_count != 1:

                raise ConflictException(
                    "Scene detection run "
                    "is no longer active"
                )

        except PyMongoError as exc:

            raise self.database_error(
                exc
            ) from None

    async def save_shots(
        self,
        video_id,
        run_id,
        shots
    ):

        videos, scenes = (
            await self.collections()
        )

        video_oid = to_object_id(
            video_id
        )

        now = utc_now()

        try:

            active = await videos.find_one(

                {

                    "_id": video_oid,

                    "scene_detection.run_id":
                        run_id,

                    "scene_detection.status":
                        "running"
                },

                {
                    "_id": 1
                }
            )

            if active is None:

                raise ConflictException(
                    "Scene detection run "
                    "is no longer active"
                )

            # Remove only unpublished Stage 6
            # records left by a previous failed run.
            #
            # Completed runs cannot be claimed again.

            await scenes.delete_many(

                {

                    "video_id": video_oid,

                    "detection_source":
                        SOURCE
                }
            )

            records = []

            for shot in shots:

                record = {

                    "video_id": video_oid,

                    "detection_source": SOURCE,

                    "detection_run_id": run_id,

                    **shot.model_dump(),

                    # Fields for later ML stages.

                    "location": None,

                    "time_of_day": None,

                    "scene_description": None,

                    "characters": [],

                    "objects": [],

                    "actions": [],

                    "dialogue": [],

                    "keyframes": [],

                    "created_at": now,

                    "updated_at": now
                }

                records.append(
                    record
                )

            await scenes.insert_many(

                records,

                ordered=True
            )

            logger.info(

                "Detected scenes saved | "
                "video_id=%s | scenes=%s",

                video_id,

                len(records)
            )

        except PyMongoError as exc:

            raise self.database_error(
                exc
            ) from None

    async def get_shots(
        self,
        video_id,
        run_id,
        limit
    ):

        _, scenes = (
            await self.collections()
        )

        try:

            cursor = scenes.find(

                {

                    "video_id": to_object_id(
                        video_id
                    ),

                    "detection_source":
                        SOURCE,

                    "detection_run_id":
                        run_id
                }
            )

            cursor = cursor.sort(

                "scene_number",

                ASCENDING
            ).limit(
                limit
            )

            return await cursor.to_list(
                length=limit
            )

        except PyMongoError as exc:

            raise self.database_error(
                exc
            ) from None

    async def recover_interrupted(self):

        videos, _ = (
            await self.collections()
        )

        now = utc_now()

        result = await videos.update_many(

            {

                "scene_detection.status": {

                    "$in": [
                        "pending",
                        "running"
                    ]
                }
            },

            {

                "$set": {

                    "scene_detection.status":
                        "failed",

                    "scene_detection.phase":
                        "failed",

                    "scene_detection.message":
                        "Scene detection interrupted "
                        "by server restart; retry",

                    "scene_detection.updated_at":
                        now,

                    "updated_at": now
                }
            }
        )

        if result.modified_count:

            logger.warning(

                "Recovered interrupted "
                "scene detection runs | count=%s",

                result.modified_count
            )


scene_detection_repository = (
    SceneDetectionRepository()
)