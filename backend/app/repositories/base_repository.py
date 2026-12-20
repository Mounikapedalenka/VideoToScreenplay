from enum import Enum

from pydantic import BaseModel

from pymongo import DESCENDING, ReturnDocument

from pymongo.errors import (
    PyMongoError,
    DuplicateKeyError
)

from app.config.database import get_database

from app.config.logging import logger

from app.models.base import utc_now

from app.utils.object_id import (
    to_object_id,
    serialize_document
)

from app.core.exceptions import (
    ConflictException,
    ServiceUnavailableException
)

def bson_compatible(value):

    if isinstance(value, Enum):
        return value.value

    if isinstance(value, dict):

        return {
            key: bson_compatible(item)
            for key, item in value.items()
        }

    if isinstance(value, list):

        return [
            bson_compatible(item)
            for item in value
        ]

    return value

class BaseRepository:

    def __init__(self, collection_name: str):

        self.collection_name = collection_name

    async def get_collection(self):

        database = await get_database()

        return database[self.collection_name]

    def handle_database_error(self, exc):

        logger.error(
            "Database operation failed | "
            "collection=%s | type=%s",
            self.collection_name,
            type(exc).__name__
        )

        if isinstance(exc, DuplicateKeyError):

            raise ConflictException(
                "A conflicting record already exists"
            ) from None

        raise ServiceUnavailableException(
            "Database operation could not be completed"
        ) from None

    async def create(self, document: BaseModel):

        collection = await self.get_collection()

        data = bson_compatible(
            document.model_dump(mode="python")
        )

        if "video_id" in data:

            data["video_id"] = to_object_id(
                data["video_id"]
            )

        try:

            result = await collection.insert_one(data)

            data["_id"] = result.inserted_id

            return serialize_document(data)

        except PyMongoError as exc:

            self.handle_database_error(exc)

    async def find_by_id(self, document_id: str):

        collection = await self.get_collection()

        try:

            document = await collection.find_one({
                "_id": to_object_id(document_id)
            })

            return serialize_document(document)

        except PyMongoError as exc:

            self.handle_database_error(exc)

    async def find_many(
        self,
        filters=None,
        skip=0,
        limit=20,
        sort=None
    ):

        collection = await self.get_collection()

        try:

            cursor = collection.find(
                filters or {}
            )

            cursor = cursor.sort(
                sort or [
                    ("created_at", DESCENDING),
                    ("_id", DESCENDING)
                ]
            ).skip(skip).limit(limit)

            documents = await cursor.to_list(
                length=limit
            )

            return serialize_document(documents)

        except PyMongoError as exc:

            self.handle_database_error(exc)

    async def count(self, filters=None):

        collection = await self.get_collection()

        try:

            return await collection.count_documents(
                filters or {}
            )

        except PyMongoError as exc:

            self.handle_database_error(exc)

    async def update_by_id(
        self,
        document_id: str,
        updates: dict
    ):

        collection = await self.get_collection()

        data = bson_compatible(updates.copy())

        data.pop("_id", None)
        data.pop("id", None)
        data.pop("created_at", None)
        data.pop("video_id", None)

        data["updated_at"] = utc_now()

        try:

            document = await collection.find_one_and_update(
                {
                    "_id": to_object_id(document_id)
                },
                {
                    "$set": data
                },
                return_document=ReturnDocument.AFTER
            )

            return serialize_document(document)

        except PyMongoError as exc:

            self.handle_database_error(exc)

    async def delete_by_id(self, document_id: str):

        collection = await self.get_collection()

        try:

            result = await collection.delete_one({
                "_id": to_object_id(document_id)
            })

            return result.deleted_count == 1

        except PyMongoError as exc:

            self.handle_database_error(exc)