from datetime import datetime

from typing import Literal

from pydantic import (
    BaseModel,
    Field,
    model_validator
)


class ObjectDetectionRequest(BaseModel):

    confidence: float | None = Field(
        default=None,
        ge=0.1,
        le=0.9
    )


class DetectedObject(BaseModel):

    label: str

    confidence: float = Field(
        ge=0,
        le=1
    )

    peak_count: int = Field(
        ge=1
    )

    frames_seen: int = Field(
        ge=1
    )

    first_seen: float = Field(
        ge=0
    )

    last_seen: float = Field(
        ge=0
    )

    @model_validator(mode="after")
    def validate_timestamps(self):

        if self.last_seen < self.first_seen:

            raise ValueError(
                "last_seen must be >= first_seen"
            )

        return self


class DetectedCharacter(BaseModel):

    character_id: str

    track_id: int = Field(
        ge=0
    )

    label: str = "person"

    confidence: float = Field(
        ge=0,
        le=1
    )

    frames_seen: int = Field(
        ge=1
    )

    first_seen: float = Field(
        ge=0
    )

    last_seen: float = Field(
        ge=0
    )

    @model_validator(mode="after")
    def validate_timestamps(self):

        if self.last_seen < self.first_seen:

            raise ValueError(
                "Invalid character timestamps"
            )

        return self


class SceneObjectObservation(BaseModel):

    scene_number: int = Field(
        ge=1
    )

    start_time: float = Field(
        ge=0
    )

    end_time: float = Field(
        gt=0
    )

    analyzed_frames: int = Field(
        ge=1
    )

    peak_people: int = Field(
        default=0,
        ge=0
    )

    characters: list[DetectedCharacter] = Field(
        default_factory=list
    )

    objects: list[DetectedObject] = Field(
        default_factory=list
    )

    warnings: list[str] = Field(
        default_factory=list
    )

    @model_validator(mode="after")
    def validate_scene(self):

        if self.end_time <= self.start_time:

            raise ValueError(
                "Invalid scene duration"
            )

        for observation in [
            *self.characters,
            *self.objects
        ]:

            if (
                observation.first_seen
                < self.start_time - 0.001

                or observation.last_seen
                >= self.end_time + 0.001
            ):

                raise ValueError(
                    "Observation falls outside scene"
                )

            if (
                observation.frames_seen
                > self.analyzed_frames
            ):

                raise ValueError(
                    "Invalid observation frame count"
                )

        return self


class ObjectDetectionSummary(BaseModel):

    scene_count: int = Field(
        ge=1
    )

    analyzed_frames: int = Field(
        ge=1
    )

    total_character_tracks: int = Field(
        ge=0
    )

    unique_object_labels: list[str] = Field(
        default_factory=list
    )


class ObjectDetectionResult(BaseModel):

    video_id: str

    scene_run_id: str

    model_name: str

    tracker: str = "ByteTrack"

    tracking_scope: Literal["scene"] = "scene"

    confidence_threshold: float = Field(
        ge=0,
        le=1
    )

    fps: float = Field(
        gt=0
    )

    summary: ObjectDetectionSummary

    items: list[SceneObjectObservation]

    warnings: list[str] = Field(
        default_factory=list
    )

    @model_validator(mode="after")
    def validate_result(self):

        if len(self.items) != self.summary.scene_count:

            raise ValueError(
                "Scene count mismatch"
            )

        total_frames = sum(
            item.analyzed_frames
            for item in self.items
        )

        if total_frames != self.summary.analyzed_frames:

            raise ValueError(
                "Frame count mismatch"
            )

        track_count = sum(
            len(item.characters)
            for item in self.items
        )

        if (
            track_count
            != self.summary.total_character_tracks
        ):

            raise ValueError(
                "Character track count mismatch"
            )

        labels = sorted({
            obj.label

            for item in self.items

            for obj in item.objects
        })

        if labels != self.summary.unique_object_labels:

            raise ValueError(
                "Object label summary mismatch"
            )

        return self


class ObjectDetectionStatus(BaseModel):

    video_id: str

    run_id: str | None = None

    scene_run_id: str | None = None

    status: Literal[
        "idle",
        "pending",
        "running",
        "completed",
        "failed"
    ] = "idle"

    progress: int = Field(
        default=0,
        ge=0,
        le=100
    )

    phase: str = "idle"

    message: str = ""

    confidence: float | None = None

    summary: ObjectDetectionSummary | None = None

    error_message: str | None = None

    updated_at: datetime | None = None