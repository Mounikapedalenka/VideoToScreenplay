from pymongo import DESCENDING

from app.repositories.base_repository import (
    BaseRepository
)

from app.models.enums import (
    JobStatus,
    ProcessingStage
)

from app.models.base import utc_now

from app.utils.object_id import to_object_id

from app.core.exceptions import (
    BadRequestException
)

class JobRepository(BaseRepository):

    def __init__(self):

        super().__init__("processing_jobs")

    async def get_jobs_by_video(
        self,
        video_id: str,
        skip: int = 0,
        limit: int = 20
    ):

        return await self.find_many(
            filters={
                "video_id": to_object_id(video_id)
            },
            skip=skip,
            limit=limit,
            sort=[
                ("created_at", DESCENDING)
            ]
        )

    async def update_progress(
        self,
        job_id: str,
        progress: int,
        stage: ProcessingStage,
        message: str
    ):

        if not 0 <= progress <= 100:

            raise BadRequestException(
                "Progress must be between 0 and 100"
            )

        return await self.update_by_id(
            job_id,
            {
                "progress": progress,
                "current_stage": stage.value,
                "message": message
            }
        )

    async def mark_running(self, job_id: str):

        return await self.update_by_id(
            job_id,
            {
                "status": JobStatus.RUNNING.value,
                "started_at": utc_now()
            }
        )

    async def mark_completed(self, job_id: str):

        return await self.update_by_id(
            job_id,
            {
                "status": JobStatus.COMPLETED.value,
                "current_stage": (
                    ProcessingStage.COMPLETED.value
                ),
                "progress": 100,
                "message": "Processing completed",
                "completed_at": utc_now()
            }
        )

    async def mark_failed(
        self,
        job_id: str,
        error_message: str
    ):

        return await self.update_by_id(
            job_id,
            {
                "status": JobStatus.FAILED.value,
                "error_message": error_message,
                "message": "Processing failed",
                "completed_at": utc_now()
            }
        )

job_repository = JobRepository()