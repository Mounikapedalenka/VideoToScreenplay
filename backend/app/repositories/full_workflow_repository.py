from datetime import timedelta
from uuid import uuid4

from bson import BSON
from pymongo import ASCENDING, DESCENDING, ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.repositories.processing_repository import (
    db,
    utc_now,
    find_video,
    jobs_collection
)


workflows = db["hybrid_workflows"]

workers = db["hybrid_worker_presence"]

LEASE_SECONDS = 120


def initialize_workflow_indexes():

    workflows.create_index(
        "job_id",
        unique=True
    )

    workflows.create_index(
        "slot",
        unique=True,
        partialFilterExpression={"active": True},
        name="one_active_full_workflow"
    )

    workflows.create_index([
        ("video_id", ASCENDING),
        ("created_at", DESCENDING)
    ])


def public_job(job):

    if job is None:
        return None

    result = dict(job)

    result.pop("results", None)
    result.pop("lease_token", None)

    if "_id" in result:
        result["_id"] = str(result["_id"])

    lease_until = result.get("lease_until")

    if (
        result.get("status") == "running"
        and lease_until
        and lease_until <= utc_now()
    ):

        result["worker_contact_lost"] = True

        result["message"] = (
            "Worker heartbeat expired. "
            "Manual recovery is required."
        )

    return result


def enqueue_workflow(video_id):

    video = find_video(video_id)

    if video is None:
        raise ValueError("Video not found")

    if (
        video.get("storage_backend") != "gridfs"
        or not video.get("gridfs_file_id")
    ):

        raise ValueError(
            "Video must be stored in GridFS"
        )

    if jobs_collection.find_one({
        "video_id": video_id,
        "active": True
    }):

        raise ValueError(
            "An earlier video processing job is active"
        )

    now = utc_now()

    job = {
        "job_id": str(uuid4()),
        "video_id": video_id,

        "slot": "workspace-owner",

        "status": "queued",
        "active": True,

        "progress": 0,
        "completed_stages": 0,
        "current_stage": None,

        "message": "Waiting for local AI worker",

        "worker_id": None,
        "lease_token": None,
        "lease_until": None,

        "results": {},

        "created_at": now,
        "updated_at": now
    }

    try:

        workflows.insert_one(job)

    except DuplicateKeyError:

        raise ValueError(
            "Another screenplay workflow is active"
        ) from None

    return public_job(job)


def get_latest_workflow(video_id):

    job = workflows.find_one(
        {"video_id": video_id},
        projection={
            "results": 0,
            "lease_token": 0
        },
        sort=[("created_at", DESCENDING)]
    )

    return public_job(job)


def claim_workflow(worker_id):

    now = utc_now()

    return workflows.find_one_and_update(
        {
            "status": "queued",
            "active": True
        },
        {
            "$set": {
                "status": "running",
                "worker_id": worker_id,
                "lease_token": str(uuid4()),
                "lease_until": now + timedelta(
                    seconds=LEASE_SECONDS
                ),
                "message": "Workflow claimed by worker",
                "updated_at": now
            }
        },
        sort=[("created_at", ASCENDING)],
        return_document=ReturnDocument.AFTER
    )


def lease_filter(job):

    return {
        "job_id": job["job_id"],
        "active": True,
        "lease_token": job["lease_token"],
        "lease_until": {
            "$gt": utc_now()
        }
    }


def renew_workflow(job):

    result = workflows.update_one(
        lease_filter(job),
        {
            "$set": {
                "lease_until": utc_now() + timedelta(
                    seconds=LEASE_SECONDS
                )
            }
        }
    )

    return result.matched_count == 1


def update_workflow(job, fields):

    updates = {
        **fields,
        "updated_at": utc_now()
    }

    result = workflows.update_one(
        lease_filter(job),
        {"$set": updates}
    )

    if result.matched_count != 1:

        raise RuntimeError(
            "Workflow lease is no longer valid"
        )


def save_stage_result(
    job,
    stage,
    data,
    stage_status
):

    snapshot = {
        "data": data,
        "stage_status": stage_status
    }

    # Prevent oversized MongoDB documents.

    max_bytes = (
        2 * 1024 * 1024
        if stage == 11
        else 512 * 1024
    )

    if len(BSON.encode(snapshot)) > max_bytes:

        if stage == 11:

            raise RuntimeError(
                "Screenplay result exceeds snapshot limit"
            )

        snapshot = {
            "data": None,
            "truncated": True,
            "stage_status": {
                "status": stage_status.get("status"),
                "message": (
                    "Detailed evidence exceeds "
                    "the workflow snapshot limit"
                )
            }
        }

    completed = stage - 4

    update_workflow(
        job,
        {
            f"results.{stage}": snapshot,

            "completed_stages": completed,

            "progress": round(
                completed / 8 * 100
            ),

            "message": f"Stage {stage} completed"
        }
    )


def get_stage_result(
    video_id,
    job_id,
    stage
):

    result = workflows.find_one(
        {
            "video_id": video_id,
            "job_id": job_id
        },
        {
            "_id": 0,
            f"results.{stage}": 1
        }
    )

    if not result:
        return None

    return result.get(
        "results",
        {}
    ).get(str(stage))


def update_worker_presence(worker_id):

    workers.update_one(
        {
            "_id": "workspace-owner"
        },
        {
            "$set": {
                "worker_id": worker_id,
                "last_seen": utc_now()
            }
        },
        upsert=True
    )


def worker_is_online():

    worker = workers.find_one({
        "_id": "workspace-owner"
    })

    if not worker:
        return False

    last_seen = worker.get("last_seen")

    if last_seen is None:
        return False

    return (
        utc_now() - last_seen
    ).total_seconds() < 45


def recover_workflow(job_id):

    now = utc_now()

    job = workflows.find_one({
        "job_id": job_id,
        "active": True,
        "lease_until": {"$lte": now}
    })

    if job is None:
        return False

    # Only run this after confirming all previous
    # worker processes have stopped.

    jobs_collection.update_many(
        {
            "video_id": job["video_id"],
            "dispatch_mode": "local",
            "active": True
        },
        {
            "$set": {
                "status": "failed",
                "active": False,
                "message": "Worker interrupted",
                "updated_at": now
            }
        }
    )

    result = workflows.update_one(
        {
            "job_id": job_id,
            "active": True,
            "lease_until": {"$lte": now}
        },
        {
            "$set": {
                "status": "failed",
                "active": False,
                "message": "Interrupted workflow recovered",
                "lease_until": None,
                "updated_at": now
            },
            "$unset": {
                "lease_token": ""
            }
        }
    )

    return result.modified_count == 1