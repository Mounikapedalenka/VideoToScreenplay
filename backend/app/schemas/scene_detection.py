from datetime import datetime

from typing import Literal

from pydantic import (
    BaseModel,
    Field,
    model_validator
)


class SceneDetectionRequest(BaseModel):

    threshold: float | None = Field(
        default=None,
        ge=5,
        le=100,
        allow_inf_nan=False
    )

    min_scene_seconds: float | None = Field(
        default=None,
        ge=0.25,
        le=5,
        allow_inf_nan=False
    )


class DetectedShot(BaseModel):

    scene_number: int = Field(
        ge=1
    )

    start_frame: int = Field(
        ge=0
    )

    end_frame: int = Field(
        gt=0
    )

    start_time: float = Field(
        ge=0,
        allow_inf_nan=False
    )

    end_time: float = Field(
        gt=0,
        allow_inf_nan=False
    )

    duration_seconds: float = Field(
        gt=0,
        allow_inf_nan=False
    )

    @model_validator(mode="after")
    def validate_range(self):

        if self.end_frame <= self.start_frame:

            raise ValueError(
                "End frame must exceed start frame"
            )

        if self.end_time <= self.start_time:

            raise ValueError(
                "End time must exceed start time"
            )

        return self


class SceneDetectionResult(BaseModel):

    scene_count: int = Field(
        ge=1
    )

    cut_count: int = Field(
        ge=0
    )

    fps: float = Field(
        gt=0,
        allow_inf_nan=False
    )

    decoded_frames: int = Field(
        gt=0
    )

    analyzed_duration_seconds: float = Field(
        gt=0,
        allow_inf_nan=False
    )

    timestamp_source: str = (
        "pyscenedetect_frame_timecode"
    )

    warnings: list[str] = Field(
        default_factory=list
    )


class SceneDetectionStatus(BaseModel):

    video_id: str

    run_id: str | None = None

    status: Literal[
        "idle",
        "pending",
        "running",
        "completed",
        "failed"
    ]

    progress: int = Field(
        default=0,
        ge=0,
        le=100
    )

    phase: str = "idle"

    message: str

    threshold: float | None = None

    min_scene_seconds: float | None = None

    result: SceneDetectionResult | None = None

    updated_at: datetime | None = None


class SceneTimeline(BaseModel):

    video_id: str

    result: SceneDetectionResult

    items: list[DetectedShot]