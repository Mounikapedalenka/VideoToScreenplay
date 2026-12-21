from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class ProcessingRequest(BaseModel):

    interval_seconds: float | None = Field(
        default=None,
        ge=0.25,
        le=5.0,
        allow_inf_nan=False
    )
    generate_thumbnails: bool = True


class FrameMetadata(BaseModel):

    frame_id: int = Field(gt=0)

    frame_number: int = Field(ge=0)

    timestamp_seconds: float = Field(ge=0)

    timestamp_formatted: str

    timestamp_source: Literal[
        "opencv",
        "estimated"
    ]

    filename: str

    width: int = Field(gt=0)

    height: int = Field(gt=0)


class FrameManifest(BaseModel):

    video_id: str

    job_id: str

    original_filename: str

    original_width: int

    original_height: int

    original_fps: float

    duration_seconds: float

    reported_total_frames: int | None = None

    decoded_frames: int

    extracted_frames: int

    interval_seconds: float

    thumbnail: str

    sampling_limit_reached: bool = False

    frames: list[FrameMetadata]


class ProcessingStatusResponse(BaseModel):

    video_id: str

    job_id: str | None = None

    status: Literal[
        "not_started",
        "queued",
        "processing",
        "completed",
        "failed"
    ] = "not_started"

    progress: int = Field(
        default=0,
        ge=0,
        le=100
    )

    message: str = "Video processing has not started"

    interval_seconds: float | None = None

    extracted_frames: int = 0

    decoded_frames: int = 0

    thumbnail_available: bool = False

    error: str | None = None

    started_at: datetime | None = None

    completed_at: datetime | None = None


class FrameListResponse(BaseModel):

    video_id: str

    job_id: str

    total: int

    page: int

    limit: int

    total_pages: int

    items: list[FrameMetadata]