from bson import ObjectId

from pymongo import ReturnDocument

from fastapi import HTTPException

from app.config.database import get_database

from app.models.base import utc_now

from app.utils.object_id import to_object_id


SCENE_SOURCE = "pyscenedetect_stage6"

ACTIVE_STATES = [
    "pending",
    "running"
]


class ObjectDetectionRepository:

    async def get_video_state(
        self,
        video_id: str
    ):

        database = await get_database()

        video = await database.videos.find_one(
            {
                "_id": to_object_id(
                    video_id
                )
            },

            {
                "scene_detection": 1,
                "object_detection": 1
            }
        )

        if video is None:

            raise HTTPException(
                status_code=404,
                detail="Video not found"
            )

        return video

    async def get_scene_context(
        self,
        video_id: str
    ):

        video = await self.get_video_state(
            video_id
        )

        detection = video.get(
            "scene_detection",
            {}
        )

        if detection.get("status") != "completed":

            raise HTTPException(
                status_code=409,
                detail=(
                    "Complete Stage 6 scene detection "
                    "before starting object detection"
                )
            )

        scene_run_id = detection.get(
            "run_id"
        )

        result = detection.get(
            "result"
        )

        if not scene_run_id or not result:

            raise HTTPException(
                status_code=409,
                detail="Stage 6 result is incomplete"
            )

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
                "end_time": 1
            }
        ).sort(
            "scene_number",
            1
        )

        scenes = await cursor.to_list(
            length=301
        )

        if (
            not scenes

            or len(scenes)
            != result.get("scene_count")

            or len(scenes) > 300
        ):

            raise HTTPException(
                status_code=409,
                detail="Invalid Stage 6 scene data"
            )

        return {
            "scene_run_id": scene_run_id,

            "scenes": scenes,

            "fps": result.get("fps"),

            "expected_frames": result.get(
                "decoded_frames"
            )
        }

    async def claim(
        self,
        video_id: str,
        scene_run_id: str,
        confidence: float
    ):

        database = await get_database()

        run_id = str(
            ObjectId()
        )

        state = {
            "run_id": run_id,

            "scene_run_id": scene_run_id,

            "status": "pending",

            "progress": 0,

            "phase": "queued",

            "message": (
                "Object detection queued"
            ),

            "confidence": confidence,

            "error_message": None,

            "updated_at": utc_now()
        }

        video = await (
            database.videos.find_one_and_update(
                {
                    "_id": to_object_id(
                        video_id
                    ),

                    "scene_detection.status": (
                        "completed"
                    ),

                    "scene_detection.run_id": (
                        scene_run_id
                    ),

                    "object_detection.status": {
                        "$nin": [
                            "pending",
                            "running",
                            "completed"
                        ]
                    }
                },

                {
                    "$set": {
                        "object_detection": state,

                        "updated_at": utc_now()
                    }
                },

                return_document=(
                    ReturnDocument.AFTER
                )
            )
        )

        if video is None:

            raise HTTPException(
                status_code=409,
                detail=(
                    "Object detection is already running "
                    "or completed, or scene data changed"
                )
            )

        return video[
            "object_detection"
        ]

    async def mark(
        self,
        video_id: str,
        run_id: str,
        fields: dict
    ):

        database = await get_database()

        updates = {

            f"object_detection.{key}": value

            for key, value in fields.items()
        }

        updates[
            "object_detection.updated_at"
        ] = utc_now()

        updates[
            "updated_at"
        ] = utc_now()

        result = await database.videos.update_one(
            {
                "_id": to_object_id(
                    video_id
                ),

                "object_detection.run_id": (
                    run_id
                ),

                "object_detection.status": {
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
        detection_result: dict
    ):

        return await self.mark(
            video_id=video_id,

            run_id=run_id,

            fields={
                "status": "completed",

                "progress": 100,

                "phase": "completed",

                "message": (
                    "Object and character detection completed"
                ),

                "summary": detection_result[
                    "summary"
                ],

                "result": detection_result,

                "error_message": None
            }
        )

    async def recover_interrupted(self):

        database = await get_database()

        result = await database.videos.update_many(
            {
                "object_detection.status": {
                    "$in": ACTIVE_STATES
                }
            },

            {
                "$set": {
                    "object_detection.status": (
                        "failed"
                    ),

                    "object_detection.phase": (
                        "interrupted"
                    ),

                    "object_detection.message": (
                        "Object detection interrupted"
                    ),

                    "object_detection.error_message": (
                        "The server restarted during processing. "
                        "Please retry object detection."
                    ),

                    "object_detection.updated_at": (
                        utc_now()
                    ),

                    "updated_at": utc_now()
                }
            }
        )

        return result.modified_count


object_detection_repository = (
    ObjectDetectionRepository()
)