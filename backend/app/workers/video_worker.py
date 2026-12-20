
import logging

from app.pipelines.video_pipeline import (
    run_video_pipeline
)

from app.repositories.processing_repository import (
    update_job,
    update_video
)


logger = logging.getLogger(__name__)


def process_video_worker(video_id, job_id):

    try:
        logger.info(
            "Starting video processing: %s",
            job_id
        )

        result = run_video_pipeline(
            video_id,
            job_id
        )

        logger.info(
            "Processing completed: %s",
            result["job_id"]
        )

    except Exception as error:

        logger.exception(
            "Video processing failed"
        )

        update_job(
            job_id,
            {
                "status": "failed",
                "active": False,
                "message": "Video processing failed",
                "error": str(error)
            }
        )

        update_video(
            video_id,
            {
                "processing_status": "failed"
            }
        )
