
from pathlib import Path
from app.config.settings import settings
from fastapi import (
    APIRouter,
    BackgroundTasks,
    HTTPException,
    Query
)

from fastapi.responses import (
    FileResponse,
    Response
)

from gridfs.errors import (
    GridFSError,
    NoFile
)

from pymongo.errors import PyMongoError

from app.repositories.processing_repository import (
    read_stored_frame
)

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

@router.post(
    "/{video_id}/start",

    status_code=202
)
def start_processing(
    video_id: str,

    request: ProcessingRequest,

    background_tasks: BackgroundTasks
):

    video = require_video(
        video_id
    )

    if settings.PROCESSING_MODE == "hybrid":

        # The cloud backend does not need to
        # download the video or decode frames.

        if (
            video.get("storage_backend")
            != "gridfs"

            or not video.get("gridfs_file_id")
        ):

            raise HTTPException(
                status_code=409,

                detail=(
                    "Hybrid processing requires "
                    "a video stored in GridFS"
                )
            )

        job = create_processing_job(
            video_id,

            request.model_dump(),

            dispatch_mode="hybrid"
        )

        if job is None:

            raise HTTPException(
                status_code=409,

                detail=(
                    "Video already has an active "
                    "processing job"
                )
            )

        return {
            "success": True,

            "message": (
                "Video processing queued. "
                "Waiting for local worker."
            ),

            "data": job
        }

    # -----------------------------------------
    # Existing local processing mode
    # -----------------------------------------

    try:

        resolve_video_path(video)

    except FileNotFoundError as error:

        raise HTTPException(
            status_code=404,

            detail=str(error)
        )

    except (
        PyMongoError,

        GridFSError
    ):

        raise HTTPException(
            status_code=503,

            detail="Video storage is unavailable"
        ) from None

    except (
        ValueError,

        RuntimeError
    ):

        raise HTTPException(
            status_code=409,

            detail="Stored video information is invalid"
        ) from None

    job = create_processing_job(
        video_id,

        request.model_dump(),

        dispatch_mode="local"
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

@router.get(
    "/{video_id}/frames/{frame_id}/image"
)
def serve_frame(
    video_id: str,

    frame_id: str,

    thumbnail: bool = False
):

    require_video(video_id)

    frame = get_frame(
        frame_id
    )

    if (
        not frame

        or frame["video_id"] != video_id
    ):

        raise HTTPException(
            status_code=404,

            detail="Frame not found"
        )

    # Ensure the frame belongs to a valid job.

    job = get_job(
        frame["job_id"]
    )

    if (
        not job

        or job["video_id"] != video_id
    ):

        raise HTTPException(
            status_code=404,

            detail="Frame processing job not found"
        )

    headers = {
        "Cache-Control": "private, no-store",

        "X-Content-Type-Options": "nosniff"
    }

    # -----------------------------------------
    # GridFS frame retrieval
    # -----------------------------------------

    if frame.get(
        "storage_backend"
    ) == "gridfs":

        try:

            content = read_stored_frame(
                frame,

                thumbnail=thumbnail
            )

            return Response(
                content=content,

                media_type="image/jpeg",

                headers=headers
            )

        except (
            NoFile,
            FileNotFoundError
        ):

            raise HTTPException(
                status_code=404,

                detail="Frame image not found in GridFS"
            ) from None

        except (
            PyMongoError,
            GridFSError
        ):

            raise HTTPException(
                status_code=503,

                detail="Frame storage is temporarily unavailable"
            ) from None

        except ValueError:

            raise HTTPException(
                status_code=409,

                detail="Stored frame information is invalid"
            ) from None

    # -----------------------------------------
    # Legacy local frame retrieval
    # -----------------------------------------

    file_path = frame.get(
        "image_path"
    )

    if (
        thumbnail

        and frame.get("thumbnail_path")
    ):

        file_path = frame[
            "thumbnail_path"
        ]

    if not file_path:

        raise HTTPException(
            status_code=404,

            detail="Frame path is missing"
        )

    path = Path(
        file_path
    ).resolve()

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
        path=path,

        media_type="image/jpeg",

        headers=headers
    )