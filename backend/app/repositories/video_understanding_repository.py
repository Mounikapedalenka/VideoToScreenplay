import math

from bson import ObjectId

from pymongo import ReturnDocument

from fastapi import HTTPException

from pydantic import ValidationError

from app.config.database import get_database

from app.models.base import utc_now

from app.utils.object_id import to_object_id

from app.repositories.object_detection_repository import (
    object_detection_repository
)

from app.schemas.object_detection import (
    ObjectDetectionResult
)

ACTIVE_STATES = [
    "pending",
    "running"
]

class VideoUnderstandingRepository:

    async def get_context(
        self,
        video_id: str
    ):

        context = (
            await object_detection_repository
            .get_scene_context(video_id)
        )

        video = (
            await object_detection_repository
            .get_video_state(video_id)

        )

        object_state = video.get(
            "object_detection",
            {}
        )

        if object_state.get("status") != "completed":

            raise HTTPException(
                status_code=409,

                detail=(
                    "Complete Stage 7 object detection "
                    "before starting video understanding"
                )
            )

        object_run_id = object_state.get(
            "run_id"
        )

        raw_result = object_state.get(
            "result"
        )

        if (
            not object_run_id
            or not raw_result

            or object_state.get("scene_run_id")
            != context["scene_run_id"]
        ):

            raise HTTPException(
                status_code=409,

                detail=(
                    "Stage 7 result is missing "
                    "or outdated"
                )
            )

        try:

            object_result = (
                ObjectDetectionResult.model_validate(
                    raw_result
                )
            )

        except ValidationError as exc:

            raise HTTPException(
                status_code=409,
                detail="Invalid Stage 7 result"
            ) from exc

        scenes = context[
            "scenes"
        ]

        if (
            object_result.video_id != video_id

            or object_result.scene_run_id
            != context["scene_run_id"]

            or len(object_result.items)
            != len(scenes)
        ):

            raise HTTPException(
                status_code=409,

                detail=(
                    "Stage 6 and Stage 7 "
                    "results do not match"
                )
            )

        objects_by_scene = {}

        for scene, observation in zip(
            scenes,
            object_result.items
        ):

            if (
                observation.scene_number
                != scene["scene_number"]

                or not math.isclose(
                    observation.start_time,
                    scene["start_time"],
                    abs_tol=0.002
                )

                or not math.isclose(
                    observation.end_time,
                    scene["end_time"],
                    abs_tol=0.002
                )
            ):

                raise HTTPException(
                    status_code=409,

                    detail=(
                        "Stage 7 scene boundaries "
                        "do not match Stage 6"
                    )
                )

            objects_by_scene[
                scene["scene_number"]
            ] = {
                "object_labels": sorted({

                    item.label

                    for item in observation.objects
                }),

                "character_ids": [

                    item.character_id

                    for item in observation.characters
                ]
            }

        context["object_run_id"] = (
            object_run_id
        )

        context["objects_by_scene"] = (
            objects_by_scene
        )

        return context
    async def get_video_state(
        self,
        video_id: str,
        include_result: bool = True
    ):

        database = await get_database()

        projection = {

            "scene_detection.run_id": 1,

            "scene_detection.status": 1,

            "object_detection.run_id": 1,

            "object_detection.status": 1
        }

        if include_result:

            projection["video_understanding"] = 1

        else:

            status_fields = [
                "run_id",
                "scene_run_id",
                "object_run_id",
                "status",
                "progress",
                "phase",
                "message",
                "frames_per_scene",
                "model_name",
                "summary",
                "error_message",
                "updated_at"
            ]

            for field in status_fields:

                projection[
                    f"video_understanding.{field}"
                ] = 1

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
    

    async def claim(
        self,
        video_id: str,
        context: dict,
        frames_per_scene: int,
        model_name: str
    ):

        database = await get_database()

        run_id = str(
            ObjectId()
        )

        state = {
            "run_id": run_id,

            "scene_run_id": context[
                "scene_run_id"
            ],

            "object_run_id": context[
                "object_run_id"
            ],

            "status": "pending",

            "progress": 0,

            "phase": "queued",

            "message": (
                "Video understanding queued"
            ),

            "frames_per_scene": (
                frames_per_scene
            ),

            "model_name": model_name,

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
                        context["scene_run_id"]
                    ),

                    "object_detection.status": (
                        "completed"
                    ),

                    "object_detection.run_id": (
                        context["object_run_id"]
                    ),

                    "video_understanding.status": {
                        "$nin": [
                            "pending",
                            "running"
                        ]
                    }
                },

                {
                    "$set": {
                        "video_understanding": state,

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
                    "Video understanding is already "
                    "running or completed, or prior "
                    "processing data has changed"
                )
            )

        return video[
            "video_understanding"
        ]

    async def mark(
        self,
        video_id: str,
        run_id: str,
        fields: dict
    ):

        database = await get_database()

        updates = {

            f"video_understanding.{key}": value

            for key, value in fields.items()
        }

        updates[
            "video_understanding.updated_at"
        ] = utc_now()

        updates[
            "updated_at"
        ] = utc_now()

        result = await database.videos.update_one(
            {
                "_id": to_object_id(
                    video_id
                ),

                "video_understanding.run_id": (
                    run_id
                ),

                "video_understanding.status": {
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

        return await self.mark(
            video_id=video_id,

            run_id=run_id,

            fields={
                "status": "completed",

                "progress": 100,

                "phase": "completed",

                "message": (
                    "Video understanding completed; "
                    "descriptions require review"
                ),

                "summary": result[
                    "summary"
                ],

                "result": result,

                "error_message": None
            }
        )

    async def recover_interrupted(self):

        database = await get_database()

        result = await database.videos.update_many(
            {
                "video_understanding.status": {
                    "$in": ACTIVE_STATES
                }
            },

            {
                "$set": {
                    "video_understanding.status": (
                        "failed"
                    ),

                    "video_understanding.phase": (
                        "interrupted"
                    ),

                    "video_understanding.message": (
                        "Video understanding interrupted"
                    ),

                    "video_understanding.error_message": (
                        "Server restarted during processing. "
                        "Please retry video understanding."
                    ),

                    "video_understanding.updated_at": (
                        utc_now()
                    ),

                    "updated_at": utc_now()
                }
            }
        )

        return result.modified_count

video_understanding_repository = (
    VideoUnderstandingRepository()
)