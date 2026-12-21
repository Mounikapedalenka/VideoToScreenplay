from datetime import timedelta

from uuid import uuid4

from pymongo import (
    ASCENDING,

    ReturnDocument
)

from app.repositories.processing_repository import (
    jobs_collection,

    utc_now,

    worker_lease_filter
)

LEASE_SECONDS = 120

HEARTBEAT_SECONDS = 15

class QueueRepository:

    # -----------------------------------------
    # Atomically claim the next queued job
    # -----------------------------------------

    def claim_next_job(
        self,

        worker_id
    ):

        now = utc_now()

        lease_token = str(
            uuid4()
        )

        job = jobs_collection.find_one_and_update(
            {
                "dispatch_mode": "hybrid",

                "queue_state": "queued",

                "status": "pending",

                "active": True
            },

            {
                "$set": {
                    "queue_state": "running",

                    "worker_id": worker_id,

                    "lease_token": lease_token,

                    "lease_until": (
                        now + timedelta(
                            seconds=LEASE_SECONDS
                        )
                    ),

                    "heartbeat_at": now,

                    "message": (
                        "Job claimed by local worker"
                    ),

                    "updated_at": now
                }
            },

            sort=[
                ("created_at", ASCENDING)
            ],

            return_document=(
                ReturnDocument.AFTER
            )
        )

        return job

    # -----------------------------------------
    # Renew worker heartbeat
    # -----------------------------------------

    def renew_lease(
        self,

        job_id,

        lease_token
    ):

        now = utc_now()

        result = jobs_collection.update_one(
            worker_lease_filter(
                job_id,

                lease_token
            ),

            {
                "$set": {
                    "heartbeat_at": now,

                    "lease_until": (
                        now + timedelta(
                            seconds=LEASE_SECONDS
                        )
                    )
                }
            }
        )

        return result.matched_count == 1

    # -----------------------------------------
    # Finalize processing job
    # -----------------------------------------

    def finish_job(
        self,

        job_id,

        lease_token
    ):

        query = worker_lease_filter(
            job_id,

            lease_token
        )

        job = jobs_collection.find_one(
            query
        )

        if job is None:

            return False

        status = job.get(
            "status"
        )

        fields = {
            "active": False,

            "lease_until": None,

            "updated_at": utc_now()
        }

        if status == "completed":

            fields.update({
                "queue_state": "completed",

                "status": "completed",

                "progress": 100,

                "message": (
                    "Local processing completed"
                )
            })

        else:

            fields.update({
                "queue_state": "failed",

                "status": "failed",

                "message": (
                    "Local processing failed"
                ),

                "error": (
                    job.get("error")

                    or "Pipeline did not complete successfully"
                )
            })

        result = jobs_collection.update_one(
            query,

            {
                "$set": fields,

                "$unset": {
                    "lease_token": ""
                }
            }
        )

        return result.matched_count == 1

    # -----------------------------------------
    # Recover expired job manually
    # -----------------------------------------

    def recover_interrupted_job(
        self,

        job_id
    ):

        now = utc_now()

        result = jobs_collection.update_one(
            {
                "job_id": job_id,

                "dispatch_mode": "hybrid",

                "queue_state": "running",

                "active": True,

                "lease_until": {
                    "$lte": now
                }
            },

            {
                "$set": {
                    "queue_state": "failed",

                    "status": "failed",

                    "active": False,

                    "message": (
                        "Worker processing interrupted"
                    ),

                    "error": (
                        "Worker stopped before "
                        "processing completed"
                    ),

                    "lease_until": None,

                    "updated_at": now
                },

                "$unset": {
                    "lease_token": ""
                }
            }
        )

        return result.modified_count == 1

queue_repository = QueueRepository()