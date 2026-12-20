from bson import ObjectId

from pymongo import ReturnDocument

from fastapi import HTTPException

from app.config.database import get_database

from app.models.base import utc_now

from app.utils.object_id import to_object_id

ACTIVE_STATES = [
    "pending",
    "running"
]

class AudioProcessingRepository:

    async def get_video_state(
        self,
        video_id: str
    ):

        database = await get_database()

        video = await database.videos.find_one(
            {
                "_id": to_object_id(video_id)
            },

            {
                "scene_detection.run_id": 1,

                "scene_detection.status": 1,

                "audio_processing": 1
            }
        )

        if video is None:

            raise HTTPException(
                status_code=404,

                detail="Video not found"
            )

        return video

    async def claim(
        self,
        video_id: str,
        scene_run_id: str,
        model_name: str,
        language: str
    ):

        database = await get_database()

        state = {
            "run_id": str(ObjectId()),

            "scene_run_id": scene_run_id,

            "status": "pending",

            "progress": 0,

            "phase": "queued",

            "message": "Audio processing queued",

            "model_name": model_name,

            "requested_language": language,

            "error_message": None,

            "updated_at": utc_now()
        }

        video = await database.videos.find_one_and_update(
            {
                "_id": to_object_id(video_id),

                "scene_detection.status": (
                    "completed"
                ),

                "scene_detection.run_id": (
                    scene_run_id
                ),

                "audio_processing.status": {
                    "$nin": [
                        "pending",
                        "running",
                        "completed"
                    ]
                }
            },

            {
                "$set": {
                    "audio_processing": state,

                    "updated_at": utc_now()
                }
            },

            return_document=ReturnDocument.AFTER
        )

        if video is None:

            raise HTTPException(
                status_code=409,

                detail=(
                    "Audio processing is already running "
                    "or completed, or scene detection "
                    "data has changed"
                )
            )

        return video["audio_processing"]

    async def mark(
        self,
        video_id: str,
        run_id: str,
        fields: dict
    ):

        database = await get_database()

        updates = {
            f"audio_processing.{key}": value
            for key, value in fields.items()
        }

        updates[
            "audio_processing.updated_at"
        ] = utc_now()

        updates[
            "updated_at"
        ] = utc_now()

        result = await database.videos.update_one(
            {
                "_id": to_object_id(video_id),

                "audio_processing.run_id": run_id,

                "audio_processing.status": {
                    "$in": ACTIVE_STATES
                }
            },

            {
                "$set": updates
            }
        )

        return result.matched_count == 1

    async def complete(
        self,
        video_id: str,
        run_id: str,
        result: dict
    ):

        messages = {
            "no_audio": (
                "Completed: video contains no audio stream"
            ),

            "no_speech_detected": (
                "Completed: no speech segments retained"
            ),

            "transcribed": (
                "Audio transcription completed"
            )
        }

        return await self.mark(
            video_id=video_id,

            run_id=run_id,

            fields={
                "status": "completed",

                "progress": 100,

                "phase": "completed",

                "message": messages[
                    result["audio_status"]
                ],

                "summary": result["summary"],

                "result": result,

                "error_message": None
            }
        )

    async def recover_interrupted(self):

        database = await get_database()

        result = await database.videos.update_many(
            {
                "audio_processing.status": {
                    "$in": ACTIVE_STATES
                }
            },

            {
                "$set": {
                    "audio_processing.status": (
                        "failed"
                    ),

                    "audio_processing.phase": (
                        "interrupted"
                    ),

                    "audio_processing.message": (
                        "Audio processing interrupted"
                    ),

                    "audio_processing.error_message": (
                        "The server restarted during audio "
                        "processing. Please retry."
                    ),

                    "audio_processing.updated_at": (
                        utc_now()
                    ),

                    "updated_at": utc_now()
                }
            }
        )

        return result.modified_count

audio_processing_repository = (
    AudioProcessingRepository()
)