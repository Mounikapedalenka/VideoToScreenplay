
from pathlib import Path

from fastapi import (
    APIRouter,
    BackgroundTasks,
    HTTPException,
    Query
)

from fastapi.responses import FileResponse

from app.core.processing_config import FRAMES_DIR

from app.schemas.processing import (
    ProcessingRequest
)

from app.services.opencv_service import (
    resolve_video_path
)

from app.repositories.processing_repository import (
    find_video,
    create_processing_job,
    get_latest_job,
    get_latest_completed_job,
    get_job,
    get_frames,
    count_frames,
    get_frame
)

from app.workers.video_worker import (
    process_video_worker
)

router = APIRouter(
    prefix="/api/processing",
    tags=["Video Processing"]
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
def start_processing(
    video_id: str,
    request: ProcessingRequest,
    background_tasks: BackgroundTasks
):

    video = require_video(video_id)

    try:
        resolve_video_path(video)

    except FileNotFoundError as error:
        raise HTTPException(
            status_code=404,
            detail=str(error)
        )

    job = create_processing_job(
        video_id,
        request.model_dump()
    )

    if job is None:
        raise HTTPException(
            status_code=409,
            detail="Video is already being processed"
        )

    background_tasks.add_task(
        process_video_worker,
        video_id,
        job["job_id"]
    )

    return {
        "success": True,
        "message": "Video processing started",
        "data": job
    }

@router.get("/{video_id}/status")
def processing_status(video_id: str):

    require_video(video_id)

    job = get_latest_job(video_id)

    return {
        "success": True,
        "data": job
    }

@router.get("/{video_id}/metadata")
def video_metadata(video_id: str):

    require_video(video_id)

    job = get_latest_job(video_id)

    if not job or not job.get("metadata"):
        raise HTTPException(
            status_code=404,
            detail="Video metadata is not available"
        )

    return {
        "success": True,
        "data": job["metadata"]
    }

@router.get("/{video_id}/frames")
def list_frames(
    video_id: str,
    job_id: str | None = None,
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=60, ge=1, le=200)
):

    require_video(video_id)

    if job_id:
        job = get_job(job_id)
    else:
        job = get_latest_completed_job(video_id)

    if not job:
        return {
            "success": True,
            "data": [],
            "total": 0
        }

    if job["video_id"] != video_id:
        raise HTTPException(
            status_code=404,
            detail="Job not found"
        )

    frames = get_frames(
        job["job_id"],
        skip,
        limit
    )

    results = []

    for frame in frames:

        frame_id = frame["frame_id"]

        image_url = (
            f"/api/processing/{video_id}"
            f"/frames/{frame_id}/image"
        )

        results.append({
            "frame_id": frame_id,
            "frame_number": frame["frame_number"],
            "timestamp": frame["timestamp"],
            "timestamp_formatted": (
                frame["timestamp_formatted"]
            ),
            "width": frame["width"],
            "height": frame["height"],
            "image_url": image_url,
            "thumbnail_url": (
                f"{image_url}?thumbnail=true"
            )
        })

    return {
        "success": True,
        "data": results,
        "total": count_frames(job["job_id"]),
        "skip": skip,
        "limit": limit
    }

@router.get("/{video_id}/frames/{frame_id}/image")
def serve_frame(
    video_id: str,
    frame_id: str,
    thumbnail: bool = False
):

    require_video(video_id)

    frame = get_frame(frame_id)

    if not frame or frame["video_id"] != video_id:
        raise HTTPException(
            status_code=404,
            detail="Frame not found"
        )

    file_path = frame["image_path"]

    if thumbnail and frame.get("thumbnail_path"):
        file_path = frame["thumbnail_path"]

    path = Path(file_path).resolve()

    if not path.is_relative_to(
        FRAMES_DIR.resolve()
    ):
        raise HTTPException(
            status_code=403,
            detail="Invalid frame path"
        )

    if not path.is_file():
        raise HTTPException(
            status_code=404,
            detail="Frame image not found"
        )

    return FileResponse(
        path,
        media_type="image/jpeg"
    )