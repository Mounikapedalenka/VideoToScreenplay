import os

# These must be set before importing the local app.
# This process executes the existing AI routes locally.

os.environ["PROCESSING_MODE"] = "local"
os.environ["AUTH_ENABLED"] = "true"

import argparse
import asyncio
import logging
import time

from threading import Event, Thread
from uuid import uuid4

import httpx

from pymongo.errors import PyMongoError

from app.main import app, application

from app.config.settings import settings

from app.core.security import create_access_token

from app.services.video_service import video_service

from app.repositories.processing_repository import client

from app.repositories.full_workflow_repository import (
    initialize_workflow_indexes,
    claim_workflow,
    renew_workflow,
    update_workflow,
    save_stage_result,
    update_worker_presence,
    recover_workflow
)


logging.basicConfig(
    level=logging.INFO,

    format=(
        "%(asctime)s | %(levelname)s | %(message)s"
    )
)

logger = logging.getLogger("full-workflow-worker")


STAGES = [
    {
        "number": 5,
        "prefix": "processing",
        "actions": ["start"],
        "result": ["metadata"],
        "payload": {
            "interval_seconds": 1.0,
            "generate_thumbnails": True
        }
    },
    {
        "number": 6,
        "prefix": "scenes",
        "actions": ["detect", "start"],
        "result": ["", "timeline", "result"],
        "payload": {}
    },
    {
        "number": 7,
        "prefix": "objects",
        "actions": ["detect", "start"],
        "result": ["", "result"],
        "payload": {}
    },
    {
        "number": 8,
        "prefix": "understanding",
        "actions": ["start"],
        "result": ["", "result"],
        "payload": {
            "frames_per_scene": 2
        }
    },
    {
        "number": 9,
        "prefix": "audio",
        "actions": ["start"],
        "result": ["", "result"],
        "payload": {}
    },
    {
        "number": 10,
        "prefix": "integration",
        "actions": ["build", "start"],
        "result": ["", "result"],
        "payload": {}
    },
    {
        "number": 11,
        "prefix": "screenplay-generation",
        "actions": ["generate", "start"],
        "result": ["", "result"],
        "payload": {}
    },
    {
        "number": 12,
        "prefix": "screenplay-validation",
        "actions": ["validate", "start"],
        "result": ["", "report", "result"],
        "payload": {}
    }
]


def resolve_stage_routes():

    paths = app.openapi()["paths"]

    resolved = []

    for stage in STAGES:

        base = (
            f"{settings.API_PREFIX}"
            f"/{stage['prefix']}"
            "/{video_id}"
        )

        start_path = next(
            (
                f"{base}/{action}"

                for action in stage["actions"]

                if "post" in paths.get(
                    f"{base}/{action}",
                    {}
                )
            ),
            None
        )

        status_path = f"{base}/status"

        result_path = next(
            (
                (
                    f"{base}/{suffix}"
                    if suffix
                    else base
                )

                for suffix in stage["result"]

                if "get" in paths.get(
                    (
                        f"{base}/{suffix}"
                        if suffix
                        else base
                    ),
                    {}
                )
            ),
            None
        )

        if (
            not start_path
            or "get" not in paths.get(status_path, {})
            or not result_path
        ):

            raise RuntimeError(
                f"Stage {stage['number']} route contract "
                "does not match the current backend"
            )

        resolved.append({
            **stage,
            "start_path": start_path,
            "status_path": status_path,
            "result_path": result_path
        })

    return resolved


async def request_data(
    http,
    method,
    path,
    payload=None
):

    headers = {
        "Authorization": (
            f"Bearer {create_access_token()}"
        )
    }

    kwargs = {
        "headers": headers
    }

    if payload is not None:
        kwargs["json"] = payload

    response = await http.request(
        method,
        path,
        **kwargs
    )

    if response.status_code >= 400:

        logger.error(
            "%s %s returned %s",
            method,
            path,
            response.status_code
        )

        raise RuntimeError(
            f"Processing API returned "
            f"HTTP {response.status_code}"
        )

    body = response.json()

    return body.get("data", body)


async def run_stage(
    http,
    video_id,
    stage
):

    start_path = stage["start_path"].replace(
        "{video_id}",
        video_id
    )

    status_path = stage["status_path"].replace(
        "{video_id}",
        video_id
    )

    result_path = stage["result_path"].replace(
        "{video_id}",
        video_id
    )

    current = await request_data(
        http,
        "GET",
        status_path
    )

    current = current or {}

    if current.get("status") != "completed":

        if current.get("status") in {
            "pending",
            "running",
            "processing"
        }:

            raise RuntimeError(
                "A previous stage job is still active"
            )

        await request_data(
            http,
            "POST",
            start_path,
            stage["payload"]
        )

        deadline = time.monotonic() + 3600

        while True:

            current = await request_data(
                http,
                "GET",
                status_path
            )

            current = current or {}

            status = current.get(
                "status",
                "idle"
            )

            if status == "completed":
                break

            if status not in {
                "pending",
                "running",
                "processing",
                "queued"
            }:

                raise RuntimeError(
                    f"Stage {stage['number']} "
                    f"ended with status: {status}"
                )

            if time.monotonic() >= deadline:

                raise RuntimeError(
                    "Stage status polling timed out"
                )

            await asyncio.sleep(3)

    result = await request_data(
        http,
        "GET",
        result_path
    )

    return result, current


def heartbeat_loop(
    job,
    worker_id,
    stop_event,
    lost_event
):

    while not stop_event.wait(15):

        try:

            if not renew_workflow(job):

                lost_event.set()

                logger.error(
                    "Workflow lease lost"
                )

                return

            update_worker_presence(
                worker_id
            )

        except PyMongoError:

            logger.exception(
                "MongoDB heartbeat failed"
            )


async def process_workflow(
    http,
    job,
    worker_id,
    stages
):

    stop_event = Event()

    lost_event = Event()

    heartbeat = Thread(
        target=heartbeat_loop,

        args=(
            job,
            worker_id,
            stop_event,
            lost_event
        ),

        daemon=True
    )

    heartbeat.start()

    current_stage = 5

    try:

        video_id = job["video_id"]

        # Restore original video from GridFS
        # before invoking the processing services.

        await video_service.get_video_file(
            video_id
        )

        for stage in stages:

            current_stage = stage["number"]

            if lost_event.is_set():

                raise RuntimeError(
                    "Worker lease was lost"
                )

            await asyncio.to_thread(
                update_workflow,
                job,
                {
                    "current_stage": current_stage,
                    "message": (
                        f"Running Stage {current_stage}"
                    )
                }
            )

            logger.info(
                "Running Stage %s",
                current_stage
            )

            data, stage_status = await run_stage(
                http,
                video_id,
                stage
            )

            await asyncio.to_thread(
                save_stage_result,
                job,
                current_stage,
                data,
                stage_status
            )

            logger.info(
                "Stage %s completed",
                current_stage
            )

        await asyncio.to_thread(
            update_workflow,
            job,
            {
                "status": "completed",
                "active": False,
                "progress": 100,
                "current_stage": None,
                "lease_until": None,
                "message": (
                    "Screenplay workflow completed. "
                    "Human review is required."
                )
            }
        )

        logger.info(
            "Full screenplay workflow completed"
        )

    except Exception:

        logger.exception(
            "Workflow failed at Stage %s",
            current_stage
        )

        # Do not automatically release or reassign
        # a possibly interrupted AI execution.

        try:

            await asyncio.to_thread(
                update_workflow,
                job,
                {
                    "status": "recovery_required",
                    "message": (
                        f"Stage {current_stage} failed. "
                        "Check local worker logs."
                    )
                }
            )

        except Exception:

            logger.exception(
                "Unable to update failed workflow"
            )

    finally:

        stop_event.set()

        await asyncio.to_thread(
            heartbeat.join
        )


async def run_worker():

    if (
        settings.VIDEO_STORAGE_BACKEND != "gridfs"
        or settings.FRAME_STORAGE_BACKEND != "gridfs"
    ):

        raise RuntimeError(
            "GridFS video and frame storage must be enabled"
        )

    stages = resolve_stage_routes()

    await asyncio.to_thread(
        initialize_workflow_indexes
    )

    worker_id = f"local-{uuid4().hex[:12]}"

    logger.info(
        "Full workflow worker started: %s",
        worker_id
    )

    transport = httpx.ASGITransport(
        app=application,
        raise_app_exceptions=False
    )

    # Run startup/shutdown in the laptop process.

    async with app.router.lifespan_context(app):

        async with httpx.AsyncClient(
            transport=transport,
            base_url="http://local-worker",
            timeout=None
        ) as http:

            while True:

                try:

                    await asyncio.to_thread(
                        update_worker_presence,
                        worker_id
                    )

                    job = await asyncio.to_thread(
                        claim_workflow,
                        worker_id
                    )

                    if job is None:

                        await asyncio.sleep(
                            settings.WORKER_POLL_SECONDS
                        )

                        continue

                    await process_workflow(
                        http,
                        job,
                        worker_id,
                        stages
                    )

                except PyMongoError:

                    logger.exception(
                        "MongoDB operation failed"
                    )

                    await asyncio.sleep(10)


def main():

    parser = argparse.ArgumentParser()

    parser.add_argument(
        "--check",
        action="store_true"
    )

    parser.add_argument("--recover-job")

    parser.add_argument(
        "--confirm-worker-stopped",
        action="store_true"
    )

    args = parser.parse_args()

    try:

        if args.check:

            for stage in resolve_stage_routes():

                print(
                    f"Stage {stage['number']}: "
                    f"{stage['start_path']} | "
                    f"{stage['status_path']} | "
                    f"{stage['result_path']}"
                )

            print("All stage routes identified")

            return

        if args.recover_job:

            if not args.confirm_worker_stopped:

                parser.error(
                    "Stop all previous workers first"
                )

            recovered = recover_workflow(
                args.recover_job
            )

            print(
                "Workflow recovered"
                if recovered
                else "Workflow unavailable or lease not expired"
            )

            return

        asyncio.run(run_worker())

    except KeyboardInterrupt:

        logger.info(
            "Workflow worker stopped"
        )

    finally:

        client.close()


if __name__ == "__main__":
    main()