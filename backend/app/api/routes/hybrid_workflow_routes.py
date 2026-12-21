from fastapi import APIRouter, HTTPException
from fastapi.responses import Response

from gridfs.errors import NoFile, GridFSError
from pymongo.errors import PyMongoError

from app.repositories.full_workflow_repository import (
    enqueue_workflow,
    get_latest_workflow,
    get_stage_result,
    worker_is_online
)

from app.repositories.processing_repository import (
    find_video,
    get_latest_completed_job,
    get_frames,
    get_frame,
    read_stored_frame
)


router = APIRouter(
    prefix="/hybrid",
    tags=["Hybrid Workflow"]
)


def require_video(video_id):

    video = find_video(video_id)

    if video is None:

        raise HTTPException(
            status_code=404,
            detail="Video not found"
        )

    return video


@router.post("/{video_id}/start", status_code=202)
def start_workflow(video_id: str):

    video = require_video(video_id)

    canonical_id = str(video["_id"])

    try:

        job = enqueue_workflow(
            canonical_id
        )

    except ValueError as exc:

        raise HTTPException(
            status_code=409,
            detail=str(exc)
        ) from None

    return {
        "success": True,
        "message": "Screenplay workflow queued",
        "data": job
    }


@router.get("/{video_id}/status")
def workflow_status(video_id: str):

    video = require_video(video_id)

    return {
        "success": True,

        "data": {
            "job": get_latest_workflow(
                str(video["_id"])
            ),

            "worker_online": worker_is_online()
        }
    }


@router.get("/{video_id}/jobs/{job_id}/results/{stage}")
def workflow_result(
    video_id: str,
    job_id: str,
    stage: int
):

    video = require_video(video_id)

    if stage < 5 or stage > 12:

        raise HTTPException(
            status_code=422,
            detail="Invalid processing stage"
        )

    result = get_stage_result(
        str(video["_id"]),
        job_id,
        stage
    )

    if result is None:

        raise HTTPException(
            status_code=404,
            detail="Stage result is unavailable"
        )

    return {
        "success": True,
        "data": result
    }


@router.get("/{video_id}/frames")
def list_workflow_frames(video_id: str):

    video = require_video(video_id)

    job = get_latest_completed_job(
        str(video["_id"])
    )

    if not job:
        return {
            "success": True,
            "data": []
        }

    frames = get_frames(
        job["job_id"],
        0,
        24
    )

    return {
        "success": True,

        "data": [
            {
                "frame_id": frame["frame_id"],
                "timestamp": frame["timestamp"],
                "timestamp_formatted": frame.get(
                    "timestamp_formatted"
                )
            }
            for frame in frames
        ]
    }


@router.get("/{video_id}/frames/{frame_id}/image")
def get_workflow_frame(
    video_id: str,
    frame_id: str,
    thumbnail: bool = True
):

    video = require_video(video_id)

    frame = get_frame(frame_id)

    if (
        not frame
        or frame["video_id"] != str(video["_id"])
        or frame.get("storage_backend") != "gridfs"
    ):

        raise HTTPException(
            status_code=404,
            detail="Stored frame not found"
        )

    try:

        content = read_stored_frame(
            frame,
            thumbnail=thumbnail
        )

    except (NoFile, FileNotFoundError):

        raise HTTPException(
            status_code=404,
            detail="Frame image unavailable"
        ) from None

    except (PyMongoError, GridFSError):

        raise HTTPException(
            status_code=503,
            detail="Frame storage unavailable"
        ) from None

    except ValueError:

        raise HTTPException(
            status_code=409,
            detail="Invalid frame metadata"
        ) from None

    return Response(
        content=content,

        media_type="image/jpeg",

        headers={
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff"
        }
    )