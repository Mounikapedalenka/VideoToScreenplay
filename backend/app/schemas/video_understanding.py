from datetime import datetime

from typing import Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    model_validator
)

class VideoUnderstandingRequest(BaseModel):

    frames_per_scene: int | None = Field(
        default=None,
        ge=1,
        le=8
    )

class FrameEvidence(BaseModel):

    frame_id: str

    frame_index: int = Field(
        ge=0
    )

    timestamp_seconds: float = Field(
        ge=0,
        allow_inf_nan=False
    )

class VisibleAction(BaseModel):

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True
    )

    description: str = Field(
        min_length=1,
        max_length=300
    )

    evidence_frame_ids: list[str] = Field(
        min_length=1,
        max_length=8
    )

class ModelSceneDraft(BaseModel):

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True
    )

    scene_description: str | None = Field(
        min_length=1,
        max_length=1000
    )

    setting_type: Literal[
        "interior",
        "exterior",
        "uncertain"
    ]

    location_hint: str | None = Field(
        min_length=1,
        max_length=150
    )

    visible_actions: list[VisibleAction] = Field(
        max_length=5
    )

class SceneUnderstanding(BaseModel):

    scene_number: int = Field(
        ge=1
    )

    start_time: float = Field(
        ge=0,
        allow_inf_nan=False
    )

    end_time: float = Field(
        gt=0,
        allow_inf_nan=False
    )

    sampled_frames: list[FrameEvidence] = Field(
        min_length=1,
        max_length=8
    )

    scene_description: str | None = None

    setting_type: Literal[
        "interior",
        "exterior",
        "uncertain"
    ] = "uncertain"

    location_hint: str | None = None

    visible_actions: list[VisibleAction] = Field(
        default_factory=list
    )

    stage7_object_labels: list[str] = Field(
        default_factory=list
    )

    stage7_character_ids: list[str] = Field(
        default_factory=list
    )

    parse_status: Literal[
        "parsed",
        "unparsed"
    ]

    review_required: Literal[True] = True

    unstructured_draft: str | None = Field(
        default=None,
        max_length=2000
    )

    warnings: list[str] = Field(
        default_factory=list
    )

    @model_validator(mode="after")
    def validate_evidence(self):

        if self.end_time <= self.start_time:

            raise ValueError(
                "Invalid scene duration"
            )

        frame_ids = set()

        previous_index = -1

        for frame in self.sampled_frames:

            if frame.frame_id in frame_ids:

                raise ValueError(
                    "Duplicate evidence frame ID"
                )

            if frame.frame_index <= previous_index:

                raise ValueError(
                    "Evidence frames are not ordered"
                )

            if (
                frame.timestamp_seconds
                < self.start_time - 0.002

                or frame.timestamp_seconds
                >= self.end_time + 0.002
            ):

                raise ValueError(
                    "Evidence frame outside scene"
                )

            frame_ids.add(
                frame.frame_id
            )

            previous_index = frame.frame_index

        for action in self.visible_actions:

            for frame_id in action.evidence_frame_ids:

                if frame_id not in frame_ids:

                    raise ValueError(
                        "Unknown action evidence frame"
                    )

        if self.parse_status == "unparsed":

            if (
                self.scene_description is not None

                or self.visible_actions

                or self.location_hint is not None

                or self.setting_type != "uncertain"
            ):

                raise ValueError(
                    "Unparsed drafts cannot contain "
                    "structured observations"
                )

        return self

class UnderstandingSummary(BaseModel):

    scene_count: int = Field(
        ge=1
    )

    sampled_frame_count: int = Field(
        ge=1
    )

    parsed_scene_count: int = Field(
        ge=0
    )

    unparsed_scene_count: int = Field(
        ge=0
    )

    action_candidate_count: int = Field(
        ge=0
    )

class VideoUnderstandingResult(BaseModel):

    video_id: str

    scene_run_id: str

    object_run_id: str

    model_name: str

    frames_per_scene: int

    summary: UnderstandingSummary

    items: list[SceneUnderstanding]

    warnings: list[str] = Field(
        default_factory=list
    )

    @model_validator(mode="after")
    def validate_summary(self):

        if len(self.items) != self.summary.scene_count:

            raise ValueError(
                "Scene count mismatch"
            )

        sampled_count = sum(
            len(scene.sampled_frames)
            for scene in self.items
        )

        if (
            sampled_count
            != self.summary.sampled_frame_count
        ):

            raise ValueError(
                "Sampled frame count mismatch"
            )

        parsed_count = sum(
            scene.parse_status == "parsed"
            for scene in self.items
        )

        if (
            parsed_count
            != self.summary.parsed_scene_count
        ):

            raise ValueError(
                "Parsed scene count mismatch"
            )

        if (
            len(self.items) - parsed_count
            != self.summary.unparsed_scene_count
        ):

            raise ValueError(
                "Unparsed scene count mismatch"
            )

        actions = sum(
            len(scene.visible_actions)
            for scene in self.items
        )

        if (
            actions
            != self.summary.action_candidate_count
        ):

            raise ValueError(
                "Action candidate count mismatch"
            )

        return self

class VideoUnderstandingStatus(BaseModel):

    video_id: str

    run_id: str | None = None

    scene_run_id: str | None = None

    object_run_id: str | None = None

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

    frames_per_scene: int | None = None

    model_name: str | None = None

    summary: UnderstandingSummary | None = None

    error_message: str | None = None

    updated_at: datetime | None = None