
from datetime import datetime, timezone
from uuid import uuid4

from bson import ObjectId
from pymongo import MongoClient, DESCENDING
from pymongo.errors import DuplicateKeyError

from app.core.processing_config import (
    MONGODB_URI,
    DATABASE_NAME,
    VIDEOS_COLLECTION,
    JOBS_COLLECTION,
    FRAMES_COLLECTION,
)


client = MongoClient(
    MONGODB_URI,
    serverSelectionTimeoutMS=5000
)

db = client[DATABASE_NAME]

videos_collection = db[VIDEOS_COLLECTION]
jobs_collection = db[JOBS_COLLECTION]
frames_collection = db[FRAMES_COLLECTION]


def utc_now():
    return datetime.now(timezone.utc)


def serialize_document(document):
    if document is None:
        return None

    result = dict(document)

    if "_id" in result:
        result["_id"] = str(result["_id"])

    return result


def initialize_processing_indexes():
    jobs_collection.create_index(
        "job_id",
        unique=True
    )

    jobs_collection.create_index(
        "video_id",
        unique=True,
        partialFilterExpression={"active": True},
        name="one_active_processing_job"
    )

    jobs_collection.create_index(
        [("video_id", 1), ("created_at", -1)]
    )

    frames_collection.create_index(
        "frame_id",
        unique=True
    )

    frames_collection.create_index(
        [("job_id", 1), ("frame_number", 1)],
        unique=True
    )


def find_video(video_id):
    queries = [
        {"video_id": video_id},
        {"id": video_id},
        {"_id": video_id}
    ]

    if ObjectId.is_valid(video_id):
        queries.append(
            {"_id": ObjectId(video_id)}
        )

    return videos_collection.find_one(
        {"$or": queries}
    )


def update_video(video_id, data):
    video = find_video(video_id)

    if video is None:
        return

    data["updated_at"] = utc_now()

    videos_collection.update_one(
        {"_id": video["_id"]},
        {"$set": data}
    )


def create_processing_job(video_id, settings):
    job = {
        "job_id": str(uuid4()),
        "video_id": video_id,
        "status": "pending",
        "active": True,
        "progress": 0,
        "message": "Waiting for processing",
        "settings": settings,
        "metadata": None,
        "extracted_frames": 0,
        "error": None,
        "created_at": utc_now(),
        "updated_at": utc_now()
    }

    try:
        jobs_collection.insert_one(job)

    except DuplicateKeyError:
        return None

    return serialize_document(job)


def update_job(job_id, data):
    data["updated_at"] = utc_now()

    jobs_collection.update_one(
        {"job_id": job_id},
        {"$set": data}
    )


def get_job(job_id):
    job = jobs_collection.find_one(
        {"job_id": job_id}
    )

    return serialize_document(job)


def get_latest_job(video_id):
    job = jobs_collection.find_one(
        {"video_id": video_id},
        sort=[("created_at", DESCENDING)]
    )

    return serialize_document(job)


def get_latest_completed_job(video_id):
    job = jobs_collection.find_one(
        {
            "video_id": video_id,
            "status": "completed"
        },
        sort=[("created_at", DESCENDING)]
    )

    return serialize_document(job)


def insert_frame(frame_data):
    frames_collection.insert_one(frame_data)


def get_frames(job_id, skip=0, limit=100):
    cursor = frames_collection.find(
        {"job_id": job_id}
    ).sort(
        "frame_number", 1
    ).skip(skip).limit(limit)

    return [
        serialize_document(frame)
        for frame in cursor
    ]


def count_frames(job_id):
    return frames_collection.count_documents(
        {"job_id": job_id}
    )


def get_frame(frame_id):
    frame = frames_collection.find_one(
        {"frame_id": frame_id}
    )

    return serialize_document(frame)
