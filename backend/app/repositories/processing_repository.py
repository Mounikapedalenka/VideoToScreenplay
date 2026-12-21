
from datetime import datetime, timezone
from uuid import uuid4

from bson import ObjectId
from pymongo import MongoClient, DESCENDING
from pymongo.errors import DuplicateKeyError
from contextvars import ContextVar
from app.core.processing_config import (
    MONGODB_URI,
    DATABASE_NAME,
    VIDEOS_COLLECTION,
    JOBS_COLLECTION,
    FRAMES_COLLECTION,
)
from app.config.settings import settings

from app.services.processing_storage_service import (
    processing_storage_service
)

client = MongoClient(
    MONGODB_URI,

    serverSelectionTimeoutMS=(
        settings.MONGODB_SERVER_SELECTION_TIMEOUT_MS
    ),

    connectTimeoutMS=(
        settings.MONGODB_CONNECT_TIMEOUT_MS
    ),

    timeoutMS=(
        settings.MONGODB_OPERATION_TIMEOUT_MS
    ),

    maxPoolSize=(
        settings.MONGODB_MAX_POOL_SIZE
    ),

    tz_aware=True,

    appname="ScriptVisionProcessing"
)
job_lease_context = ContextVar(
    "job_lease_context",

    default=None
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

    result = dict(
        document
    )

    if "_id" in result:

        result["_id"] = str(
            result["_id"]
        )

    # Never expose the worker lease token.

    result.pop(
        "lease_token",

        None
    )

    if (
        result.get("dispatch_mode")
        == "hybrid"

        and result.get("queue_state")
        == "running"
    ):

        # The worker has not finalized the job yet.

        result["status"] = "running"

        lease_until = result.get(
            "lease_until"
        )

        if (
            lease_until is not None

            and lease_until <= utc_now()
        ):

            result["worker_contact_lost"] = True

            result["message"] = (
                "Worker heartbeat expired. "
                "Manual recovery is required."
            )

    return result


def initialize_processing_indexes():
    jobs_collection.create_index(
    [
        ("dispatch_mode", 1),

        ("queue_state", 1),

        ("created_at", 1)
    ],

    name="hybrid_queue_lookup"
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

    assert_worker_lease()

    video = find_video(
        video_id
    )

    if video is None:

        return

    data = dict(data)

    data["updated_at"] = utc_now()

    videos_collection.update_one(
        {
            "_id": video["_id"]
        },

        {
            "$set": data
        }
    )
def create_processing_job(
    video_id,

    settings,

    dispatch_mode="local"
):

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

        "dispatch_mode": dispatch_mode,

        "created_at": utc_now(),

        "updated_at": utc_now()
    }

    if dispatch_mode == "hybrid":

        job.update({
            "queue_state": "queued",

            "message": "Waiting for local AI worker",

            "worker_id": None,

            "lease_token": None,

            "lease_until": None,

            "heartbeat_at": None
        })

    try:

        jobs_collection.insert_one(
            job
        )

    except DuplicateKeyError:

        return None

    return serialize_document(
        job
    )
def worker_lease_filter(
    job_id,

    lease_token
):

    return {
        "job_id": job_id,

        "dispatch_mode": "hybrid",

        "queue_state": "running",

        "active": True,

        "lease_token": lease_token,

        "lease_until": {
            "$gt": utc_now()
        }
    }

def assert_worker_lease():

    context = job_lease_context.get()

    # Existing local processing mode.

    if context is None:

        return

    job_id, lease_token = context

    job = jobs_collection.find_one(
        worker_lease_filter(
            job_id,

            lease_token
        ),

        {
            "_id": 1
        }
    )

    if job is None:

        raise RuntimeError(
            "Worker job lease is no longer valid"
        )

def update_job(job_id, data):

    fields = dict(data)

    fields["updated_at"] = utc_now()

    context = job_lease_context.get()

    if context is not None:

        current_job_id, lease_token = context

        if current_job_id != job_id:

            raise RuntimeError(
                "Worker attempted to update another job"
            )

        # Keep the job active until the
        # queue explicitly finalizes it.

        fields["active"] = True

        query = worker_lease_filter(
            job_id,

            lease_token
        )

    else:

        query = {
            "job_id": job_id,

            "dispatch_mode": {
                "$ne": "hybrid"
            }
        }

    result = jobs_collection.update_one(
        query,

        {
            "$set": fields
        }
    )

    if result.matched_count != 1:

        raise RuntimeError(
            "Job update rejected"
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

            "status": "completed",

            "$or": [
                {
                    "dispatch_mode": {
                        "$ne": "hybrid"
                    }
                },

                {
                    "queue_state": "completed"
                }
            ]
        },

        sort=[
            ("created_at", DESCENDING)
        ]
    )

    return serialize_document(job)


def insert_frame(frame_data):

    assert_worker_lease()

    document = dict(
        frame_data
    )

    if (
        settings.FRAME_STORAGE_BACKEND
        == "gridfs"
    ):

        storage_metadata = (
            processing_storage_service
            .save_frame_files(
                db,

                document
            )
        )

        document.update(
            storage_metadata
        )

    else:

        document["storage_backend"] = (
            "local"
        )

    assert_worker_lease()

    frames_collection.insert_one(
        document
    )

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
def read_stored_frame(
    frame,
    thumbnail=False
):

    return processing_storage_service.read_frame(
        database=db,

        frame=frame,

        thumbnail=thumbnail
    )