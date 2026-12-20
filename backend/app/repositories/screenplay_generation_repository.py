from bson import (
    BSON,
    ObjectId
)

from pymongo import ReturnDocument

from pymongo.errors import DuplicateKeyError

from fastapi import HTTPException

from app.config.database import get_database

from app.models.base import utc_now

from app.utils.object_id import to_object_id

COLLECTION_NAME = "screenplay_drafts"

ACTIVE_STATES = [
    "pending",
    "running"
]

class ScreenplayGenerationRepository:

    async def get_state(
        self,
        video_id: str,
        include_result: bool = False
    ):

        database = await get_database()

        collection = database[
            COLLECTION_NAME
        ]

        query = {
            "_id": to_object_id(video_id)
        }

        if include_result:

            return await collection.find_one(
                query
            )

        return await collection.find_one(
            query,

            {
                "result": 0
            }
        )

    async def claim(
        self,
        video_id: str,
        integration_run_id: str,
        model_name: str,
        title_override: str | None
    ):

        database = await get_database()

        collection = database[
            COLLECTION_NAME
        ]

        now = utc_now()

        state = {
            "run_id": str(ObjectId()),

            "integration_run_id": integration_run_id,

            "status": "pending",

            "progress": 0,

            "phase": "queued",

            "message": "Screenplay generation queued",

            "model_name": model_name,

            "title_override": title_override,

            "error_message": None,

            "updated_at": now
        }

        try:

            document = (
                await collection.find_one_and_update(
                    {
                        "_id": to_object_id(video_id),

                        "status": {
                            "$nin": ACTIVE_STATES
                        },

                        "$or": [
                            {
                                "status": {
                                    "$ne": "completed"
                                }
                            },

                            {
                                "integration_run_id": {
                                    "$ne": integration_run_id
                                }
                            }
                        ]
                    },

                    {
                        "$set": state,

                        "$unset": {
                            "result": "",

                            "summary": "",

                            "title": ""
                        },

                        "$setOnInsert": {
                            "created_at": now
                        }
                    },

                    upsert=True,

                    return_document=ReturnDocument.AFTER
                )
            )

        except DuplicateKeyError as exc:

            raise HTTPException(
                status_code=409,

                detail=(
                    "Screenplay generation is already "
                    "running or completed for this dataset"
                )
            ) from exc

        if document is None:

            raise HTTPException(
                status_code=409,

                detail="Unable to start screenplay generation"
            )

        return document

    async def mark(
        self,
        video_id: str,
        run_id: str,
        fields: dict
    ):

        database = await get_database()

        collection = database[
            COLLECTION_NAME
        ]

        updates = {
            **fields,

            "updated_at": utc_now()
        }

        result = await collection.update_one(
            {
                "_id": to_object_id(video_id),

                "run_id": run_id,

                "status": {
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

        # Avoid exceeding MongoDB's document-size
        # limit when storing the complete draft.

        if len(
            BSON.encode(
                {"result": result}
            )
        ) > 15 * 1024 * 1024:

            raise RuntimeError(
                "Screenplay draft exceeds storage limit"
            )

        return await self.mark(
            video_id=video_id,

            run_id=run_id,

            fields={
                "status": "completed",

                "progress": 100,

                "phase": "completed",

                "message": (
                    "Screenplay draft generated; "
                    "validation required"
                ),

                "title": result["title"],

                "summary": result["summary"],

                "result": result,

                "error_message": None
            }
        )

    async def recover_interrupted(self):

        database = await get_database()

        collection = database[
            COLLECTION_NAME
        ]

        result = await collection.update_many(
            {
                "status": {
                    "$in": ACTIVE_STATES
                }
            },

            {
                "$set": {
                    "status": "failed",

                    "phase": "interrupted",

                    "message": (
                        "Screenplay generation interrupted"
                    ),

                    "error_message": (
                        "The server restarted during "
                        "screenplay generation. Please retry."
                    ),

                    "updated_at": utc_now()
                }
            }
        )

        return result.modified_count

screenplay_generation_repository = (
    ScreenplayGenerationRepository()
)