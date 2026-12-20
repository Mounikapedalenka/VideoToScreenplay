from bson import BSON

from pymongo.errors import DuplicateKeyError

from fastapi import HTTPException

from app.config.database import get_database

from app.models.base import utc_now

from app.utils.object_id import to_object_id


SCENE_SOURCE = "pyscenedetect_stage6"

COLLECTION_NAME = "scene_integrations"


class SceneIntegrationRepository:

    async def get_source_video(
        self,
        video_id: str,
        include_results: bool = True
    ):

        database = await get_database()

        if include_results:

            projection = {
                "title": 1,

                "metadata_verified": 1,

                "scene_detection": 1,

                "object_detection": 1,

                "video_understanding": 1,

                "audio_processing": 1
            }

        else:

            projection = {
                "scene_detection.status": 1,

                "scene_detection.run_id": 1,

                "object_detection.status": 1,

                "object_detection.run_id": 1,

                "video_understanding.status": 1,

                "video_understanding.run_id": 1,

                "audio_processing.status": 1,

                "audio_processing.run_id": 1
            }

        video = await database.videos.find_one(
            {
                "_id": to_object_id(video_id)
            },

            projection
        )

        if video is None:

            raise HTTPException(
                status_code=404,

                detail="Video not found"
            )

        return video

    async def get_scene_documents(
        self,
        video_id: str,
        scene_run_id: str
    ):

        database = await get_database()

        cursor = database.scenes.find(
            {
                "video_id": to_object_id(
                    video_id
                ),

                "detection_source": SCENE_SOURCE,

                "detection_run_id": scene_run_id
            },

            {
                "_id": 0,

                "scene_number": 1,

                "start_frame": 1,

                "end_frame": 1,

                "start_time": 1,

                "end_time": 1,

                "duration_seconds": 1
            }
        ).sort(
            "scene_number",
            1
        )

        scenes = await cursor.to_list(
            length=301
        )

        if not scenes or len(scenes) > 300:

            raise HTTPException(
                status_code=409,

                detail="Invalid Stage 6 scene collection"
            )

        return scenes

    async def get_saved(
        self,
        video_id: str,
        header_only: bool = False
    ):

        database = await get_database()

        collection = database[
            COLLECTION_NAME
        ]

        query = {
            "_id": to_object_id(
                video_id
            )
        }

        if header_only:

            return await collection.find_one(
                query,

                {
                    "integration_run_id": 1,

                    "source_runs": 1,

                    "result.summary": 1,

                    "updated_at": 1
                }
            )

        return await collection.find_one(
            query
        )

    async def sources_match(
        self,
        video_id: str,
        source_runs: dict
    ):

        database = await get_database()

        video = await database.videos.find_one(
            {
                "_id": to_object_id(
                    video_id
                ),

                "scene_detection.status": "completed",

                "scene_detection.run_id": (
                    source_runs["scene_run_id"]
                ),

                "object_detection.status": "completed",

                "object_detection.run_id": (
                    source_runs["object_run_id"]
                ),

                "video_understanding.status": "completed",

                "video_understanding.run_id": (
                    source_runs["understanding_run_id"]
                ),

                "audio_processing.status": "completed",

                "audio_processing.run_id": (
                    source_runs["audio_run_id"]
                )
            },

            {
                "_id": 1
            }
        )

        return video is not None

    async def save(
        self,
        video_id: str,
        result: dict
    ):

        database = await get_database()

        collection = database[
            COLLECTION_NAME
        ]

        video_object_id = to_object_id(
            video_id
        )

        now = utc_now()

        fields = {
            "integration_run_id": (
                result["integration_run_id"]
            ),

            "source_runs": (
                result["source_runs"]
            ),

            "result": result,

            "updated_at": now
        }

        document = {
            "_id": video_object_id,

            **fields,

            "created_at": now
        }

        # Leave additional headroom below MongoDB's
        # document size limit.

        if len(
            BSON.encode(document)
        ) > 15 * 1024 * 1024:

            raise HTTPException(
                status_code=413,

                detail="Integrated dataset exceeds storage limit"
            )

        update = {
            "$set": fields,

            "$setOnInsert": {
                "created_at": now
            }
        }

        try:

            await collection.update_one(
                {
                    "_id": video_object_id
                },

                update,

                upsert=True
            )

        except DuplicateKeyError:

            # Handle simultaneous first-time build requests.

            await collection.update_one(
                {
                    "_id": video_object_id
                },

                update,

                upsert=False
            )


scene_integration_repository = (
    SceneIntegrationRepository()
)