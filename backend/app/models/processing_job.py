from datetime import datetime

from pydantic import Field

from app.models.base import BaseDocument

from app.models.enums import (
    JobStatus,
    ProcessingStage
)

class ProcessingJobDocument(BaseDocument):

    video_id: str

    status: JobStatus = JobStatus.PENDING

    current_stage: ProcessingStage = (
        ProcessingStage.PENDING
    )

    progress: int = Field(
        default=0,
        ge=0,
        le=100
    )

    message: str = "Waiting for processing"

    error_message: str | None = None

    started_at: datetime | None = None

    completed_at: datetime | None = None

    retry_count: int = Field(
        default=0,
        ge=0
    )