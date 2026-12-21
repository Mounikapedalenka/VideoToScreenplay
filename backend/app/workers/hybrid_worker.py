import argparse

import logging

import socket

import time

from threading import (
    Event,

    Thread
)

from uuid import uuid4

from pymongo.errors import PyMongoError

from app.config.settings import settings

from app.repositories.processing_repository import (
    client,

    initialize_processing_indexes,

    job_lease_context
)

from app.repositories.queue_repository import (
    queue_repository,

    HEARTBEAT_SECONDS
)

from app.workers.video_worker import (
    process_video_worker
)

logging.basicConfig(
    level=logging.INFO,

    format=(
        "%(asctime)s | "
        "%(levelname)s | "
        "%(message)s"
    )
)

logger = logging.getLogger(
    "scriptvision-worker"
)

class HybridWorker:

    def __init__(self):

        self.worker_id = (
            f"local-{uuid4().hex[:12]}"
        )

        self.running = True

    # -----------------------------------------
    # Validate worker configuration
    # -----------------------------------------

    def validate_configuration(self):

        if settings.PROCESSING_MODE != "hybrid":

            raise RuntimeError(
                "Set PROCESSING_MODE=hybrid "
                "before starting the worker"
            )

        if settings.VIDEO_STORAGE_BACKEND != "gridfs":

            raise RuntimeError(
                "Hybrid worker requires "
                "GridFS video storage"
            )

        if settings.FRAME_STORAGE_BACKEND != "gridfs":

            raise RuntimeError(
                "Hybrid worker requires "
                "GridFS frame storage"
            )

    # -----------------------------------------
    # Connect to MongoDB
    # -----------------------------------------

    def connect(self):

        logger.info(
            "Connecting to MongoDB Atlas..."
        )

        client.admin.command(
            "ping"
        )

        initialize_processing_indexes()

        logger.info(
            "MongoDB connected successfully"
        )

        logger.info(
            "Database: %s",

            settings.MONGODB_DATABASE
        )

    # -----------------------------------------
    # Maintain job heartbeat
    # -----------------------------------------

    def heartbeat_loop(
        self,

        job_id,

        lease_token,

        stop_event,

        lease_lost
    ):

        while not stop_event.wait(
            HEARTBEAT_SECONDS
        ):

            try:

                renewed = queue_repository.renew_lease(
                    job_id,

                    lease_token
                )

                if not renewed:

                    logger.error(
                        "Job lease expired or was removed"
                    )

                    lease_lost.set()

                    return

                logger.debug(
                    "Heartbeat renewed: %s",

                    job_id
                )

            except PyMongoError:

                logger.exception(
                    "Worker heartbeat failed"
                )

                # Temporary database failures
                # do not immediately reassign jobs.
                # The repository rejects expired leases.

            except Exception:

                logger.exception(
                    "Unexpected heartbeat failure"
                )

                lease_lost.set()

                return

    # -----------------------------------------
    # Execute a claimed job
    # -----------------------------------------

    def execute_job(
        self,

        job
    ):

        job_id = job[
            "job_id"
        ]

        video_id = job[
            "video_id"
        ]

        lease_token = job[
            "lease_token"
        ]

        logger.info(
            "Job claimed: %s",

            job_id
        )

        logger.info(
            "Video ID: %s",

            video_id
        )

        stop_event = Event()

        lease_lost = Event()

        heartbeat_thread = Thread(
            target=self.heartbeat_loop,

            args=(
                job_id,

                lease_token,

                stop_event,

                lease_lost
            ),

            daemon=True
        )

        context_token = (
            job_lease_context.set(
                (
                    job_id,

                    lease_token
                )
            )
        )

        heartbeat_thread.start()

        pipeline_returned = False

        try:

            # Run existing Stage 5 worker.

            process_video_worker(
                video_id,

                job_id
            )

            pipeline_returned = True

        except KeyboardInterrupt:

            logger.warning(
                "Worker stopped during processing"
            )

            raise

        except Exception:

            logger.exception(
                "Local processing raised an exception"
            )

            # Queue finalization will mark
            # the job failed if it still owns the lease.

            pipeline_returned = True

        finally:

            stop_event.set()

            heartbeat_thread.join()

            job_lease_context.reset(
                context_token
            )

        if not pipeline_returned:

            return

        if lease_lost.is_set():

            logger.error(
                "Job requires manual recovery: %s",

                job_id
            )

            return

        finalized = queue_repository.finish_job(
            job_id,

            lease_token
        )

        if finalized:

            logger.info(
                "Job finalized: %s",

                job_id
            )

        else:

            logger.error(
                "Could not finalize job. "
                "Manual recovery may be required: %s",

                job_id
            )

    # -----------------------------------------
    # Main polling loop
    # -----------------------------------------

    def run(self):

        self.validate_configuration()

        self.connect()

        logger.info(
            "=" * 50
        )

        logger.info(
            "ScriptVision Hybrid Worker Started"
        )

        logger.info(
            "Worker ID: %s",

            self.worker_id
        )

        logger.info(
            "Machine: %s",

            socket.gethostname()
        )

        logger.info(
            "Waiting for MongoDB processing jobs"
        )

        logger.info(
            "=" * 50
        )

        try:

            while self.running:

                try:

                    job = (
                        queue_repository
                        .claim_next_job(
                            self.worker_id
                        )
                    )

                    if job is None:

                        time.sleep(
                            settings.WORKER_POLL_SECONDS
                        )

                        continue

                    self.execute_job(
                        job
                    )

                except PyMongoError:

                    logger.exception(
                        "MongoDB operation failed"
                    )

                    time.sleep(10)

        except KeyboardInterrupt:

            logger.info(
                "Stopping hybrid worker"
            )

        finally:

            client.close()

            logger.info(
                "MongoDB connection closed"
            )

# -----------------------------------------
# Command-line interface
# -----------------------------------------

def main():

    parser = argparse.ArgumentParser(
        description=(
            "ScriptVision local AI processing worker"
        )
    )

    parser.add_argument(
        "--recover-job",

        help=(
            "Recover an expired processing job"
        )
    )

    parser.add_argument(
        "--confirm-worker-stopped",

        action="store_true",

        help=(
            "Confirm the previous worker "
            "has been completely stopped"
        )
    )

    args = parser.parse_args()

    if args.recover_job:

        if not args.confirm_worker_stopped:

            parser.error(
                "Stop the previous worker first "
                "and provide "
                "--confirm-worker-stopped"
            )

        try:

            recovered = (
                queue_repository
                .recover_interrupted_job(
                    args.recover_job
                )
            )

            if recovered:

                logger.info(
                    "Interrupted job recovered"
                )

            else:

                logger.warning(
                    "Job was not found, "
                    "is not running, "
                    "or its lease has not expired"
                )

        finally:

            client.close()

        return

    worker = HybridWorker()

    worker.run()

if __name__ == "__main__":

    main()