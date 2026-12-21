
from uuid import uuid4
from datetime import datetime, timezone

from app.core.processing_config import FRAMES_DIR

from app.services.opencv_service import (
    resolve_video_path,
    get_video_metadata,
    extract_frames
)

from app.repositories.processing_repository import (
    find_video,
    update_video,
    get_job,
    update_job,
    insert_frame
)


def run_video_pipeline(video_id, job_id):

    job = get_job(job_id)

    if job is None:
        raise ValueError(
            "Processing job not found."
        )

    video = find_video(video_id)

    if video is None:
        raise ValueError(
            "Video not found."
        )

    update_job(
        job_id,
        {
            "status": "processing",
            "progress": 0,
            "message": "Reading video metadata"
        }
    )

    update_video(
        video_id,
        {
            "processing_status": "processing"
        }
    )

    video_path = resolve_video_path(video)

    metadata = get_video_metadata(
        video_path
    )

    update_job(
        job_id,
        {
            "metadata": metadata,
            "message": "Extracting video frames"
        }
    )

    settings = job["settings"]

    output_dir = FRAMES_DIR / job_id

    extracted_count = 0

    for frame in extract_frames(
        video_path=video_path,
        output_dir=output_dir,
        metadata=metadata,
        interval_seconds=settings[
            "interval_seconds"
        ],
        generate_thumbnails = settings.get(
            "generate_thumbnails",
            True
        )
    ):

        progress = frame.pop("progress")

        frame_document = {
            "frame_id": str(uuid4()),
            "video_id": video_id,
            "job_id": job_id,
            **frame,
            "created_at": datetime.now(
                timezone.utc
            )
        }

        insert_frame(frame_document)

        extracted_count += 1

        update_job(
            job_id,
            {
                "progress": progress,
                "extracted_frames": extracted_count,
                "message": (
                    f"Extracted {extracted_count} frames"
                )
            }
        )

    update_video(
        video_id,
        {
            "processing_status": "completed",
            "frame_extraction": {
                "job_id": job_id,
                "metadata": metadata,
                "frame_count": extracted_count,
                "interval_seconds": settings[
                    "interval_seconds"
                ]
            }
        }
    )

    update_job(
        job_id,
        {
            "status": "completed",
            "active": False,
            "progress": 100,
            "extracted_frames": extracted_count,
            "message": (
                "Frame extraction completed successfully"
            ),
            "completed_at": datetime.now(
                timezone.utc
            )
        }
    )

    return {
        "video_id": video_id,
        "job_id": job_id,
        "metadata": metadata,
        "extracted_frames": extracted_count
    }
