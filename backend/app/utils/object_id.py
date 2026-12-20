from bson import ObjectId

from app.core.exceptions import (
    BadRequestException
)

def to_object_id(value: str) -> ObjectId:

    if (
        not isinstance(value, str)
        or not ObjectId.is_valid(value)
    ):

        raise BadRequestException(
            "Invalid resource ID"
        )

    return ObjectId(value)

def serialize_document(value):

    if isinstance(value, ObjectId):

        return str(value)

    if isinstance(value, list):

        return [
            serialize_document(item)
            for item in value
        ]

    if isinstance(value, dict):

        return {
            ("id" if key == "_id" else key):
                serialize_document(item)

            for key, item in value.items()
        }

    return value