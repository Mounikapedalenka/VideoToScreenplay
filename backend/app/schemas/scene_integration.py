import math

from datetime import datetime
from typing import Literal

from pydantic import (
    BaseModel,
    Field,
    model_validator
)

from app.schemas.object_detection import (
    DetectedCharacter,
    DetectedObject
)

from app.schemas.video_understanding import (
    FrameEvidence,
    VisibleAction
)

from app.schemas.audio_processing import (
    TranscriptSegment,
    SceneDialogueReference
)


class SourceRunIds(BaseModel):

    scene_run_id: str

    object_run_id: str

    understanding_run_id: str

    audio_run_id: str


class StagePrerequisite(BaseModel):

    stage: int

    name: str

    status: str

    ready: bool


class SceneBoundary(BaseModel):

    scene_number: int = Field(ge=1)

    start_frame: int = Field(ge=0)

    end_frame: int = Field(gt=0)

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
    def validate_boundary(self):

        if self.end_frame <= self.start_frame:

            raise ValueError(
                "Invalid scene frame range"
            )

        if self.end_time <= self.start_time:

            raise ValueError(
                "Invalid scene timestamp range"
            )

        if not math.isclose(
            self.duration_seconds,

            self.end_time - self.start_time,

            abs_tol=0.002
        ):

            raise ValueError(
                "Invalid scene duration"
            )

        return self


class IntegratedAction(VisibleAction):

    action_id: str

    review_required: Literal[True] = True


class IntegratedVisualEvidence(BaseModel):

    scene_description: str | None = None

    setting_type: Literal[
        "interior",
        "exterior",
        "uncertain"
    ] = "uncertain"

    location_hint: str | None = None

    time_of_day: None = None

    sampled_frames: list[FrameEvidence] = Field(
        default_factory=list
    )

    visible_actions: list[IntegratedAction] = Field(
        default_factory=list
    )

    parse_status: Literal[
        "parsed",
        "unparsed"
    ]

    review_required: Literal[True] = True

    warnings: list[str] = Field(
        default_factory=list
    )


class IntegratedDialogue(TranscriptSegment):

    primary_scene_number: int = Field(ge=1)

    scene_numbers: list[int] = Field(
        min_length=1
    )

    crosses_scene_boundary: bool

    @model_validator(mode="after")
    def validate_scene_assignment(self):

        if self.scene_numbers != sorted(
            set(self.scene_numbers)
        ):

            raise ValueError(
                "Invalid dialogue scene order"
            )

        if (
            self.primary_scene_number
            != self.scene_numbers[0]
        ):

            raise ValueError(
                "Invalid primary dialogue scene"
            )

        if (
            self.crosses_scene_boundary
            != (len(self.scene_numbers) > 1)
        ):

            raise ValueError(
                "Cross-scene dialogue mismatch"
            )

        return self


class IntegratedDialogueReference(
    SceneDialogueReference
):

    is_primary: bool


class IntegratedScene(SceneBoundary):

    analyzed_frames: int = Field(ge=1)

    peak_people: int = Field(ge=0)

    characters: list[DetectedCharacter] = Field(
        default_factory=list
    )

    objects: list[DetectedObject] = Field(
        default_factory=list
    )

    visual: IntegratedVisualEvidence

    dialogue_refs: list[
        IntegratedDialogueReference
    ] = Field(
        default_factory=list
    )

    review_flags: list[str] = Field(
        default_factory=list
    )

    object_warnings: list[str] = Field(
        default_factory=list
    )

    review_required: Literal[True] = True

    @model_validator(mode="after")
    def validate_scene_evidence(self):
        scene_frame_count = (
            self.end_frame - self.start_frame
        )
        if not (
            1 <= self.analyzed_frames <= scene_frame_count
        ):
            raise ValueError(
        f"Invalid analyzed frame count: "
        f"{self.analyzed_frames}. "
        f"Expected between 1 and "
        f"{scene_frame_count} frames."
    )

        frame_ids = set()

        for frame in self.visual.sampled_frames:

            if frame.frame_id in frame_ids:

                raise ValueError(
                    "Duplicate visual evidence ID"
                )

            if not (
                self.start_frame
                <= frame.frame_index
                < self.end_frame
            ):

                raise ValueError(
                    "Evidence frame outside scene"
                )

            if (
                frame.timestamp_seconds
                < self.start_time - 0.002

                or frame.timestamp_seconds
                > self.end_time + 0.002
            ):

                raise ValueError(
                    "Evidence timestamp outside scene"
                )

            frame_ids.add(frame.frame_id)

        action_ids = set()

        for action in self.visual.visible_actions:

            if action.action_id in action_ids:

                raise ValueError(
                    "Duplicate action ID"
                )

            action_ids.add(action.action_id)

            if not set(
                action.evidence_frame_ids
            ).issubset(frame_ids):

                raise ValueError(
                    "Unknown action evidence frame"
                )

        if self.visual.parse_status == "unparsed":

            if (
                self.visual.scene_description is not None

                or self.visual.visible_actions

                or self.visual.location_hint is not None

                or self.visual.setting_type != "uncertain"
            ):

                raise ValueError(
                    "Unparsed visual data cannot "
                    "contain structured observations"
                )

        character_ids = [
            character.character_id
            for character in self.characters
        ]

        if len(character_ids) != len(
            set(character_ids)
        ):

            raise ValueError(
                "Duplicate character IDs"
            )

        for observation in [
            *self.characters,
            *self.objects
        ]:

            if (
                observation.first_seen
                < self.start_time - 0.002

                or observation.last_seen
                > self.end_time + 0.002
            ):

                raise ValueError(
                    "Detection outside scene timeline"
                )

        return self


class IntegrationSummary(BaseModel):

    scene_count: int = Field(ge=1)

    scenes_with_description: int = Field(ge=0)

    parsed_scene_count: int = Field(ge=0)

    action_candidate_count: int = Field(ge=0)

    character_track_count: int = Field(ge=0)

    unique_object_labels: list[str] = Field(
        default_factory=list
    )

    dialogue_segment_count: int = Field(ge=0)

    scenes_with_dialogue: int = Field(ge=0)

    cross_scene_dialogue_count: int = Field(ge=0)


def calculate_integration_summary(
    scenes: list[IntegratedScene],
    dialogue: list[IntegratedDialogue]
):

    return IntegrationSummary(
        scene_count=len(scenes),

        scenes_with_description=sum(
            bool(scene.visual.scene_description)
            for scene in scenes
        ),

        parsed_scene_count=sum(
            scene.visual.parse_status == "parsed"
            for scene in scenes
        ),

        action_candidate_count=sum(
            len(scene.visual.visible_actions)
            for scene in scenes
        ),

        character_track_count=sum(
            len(scene.characters)
            for scene in scenes
        ),

        unique_object_labels=sorted({
            observation.label

            for scene in scenes

            for observation in scene.objects
        }),

        dialogue_segment_count=len(dialogue),

        scenes_with_dialogue=sum(
            bool(scene.dialogue_refs)
            for scene in scenes
        ),

        cross_scene_dialogue_count=sum(
            segment.crosses_scene_boundary
            for segment in dialogue
        )
    )


class SourceModels(BaseModel):

    object_detection_model: str

    tracker: str

    vision_language_model: str

    speech_recognition_model: str


class SceneIntegrationResult(BaseModel):

    schema_version: Literal["1.0"] = "1.0"

    integration_run_id: str

    video_id: str

    video_title: str

    source_runs: SourceRunIds

    source_models: SourceModels

    fps: float = Field(
        gt=0,
        allow_inf_nan=False
    )

    decoded_frames: int = Field(gt=0)

    duration_seconds: float = Field(
        gt=0,
        allow_inf_nan=False
    )

    audio_status: Literal[
        "no_audio",
        "no_speech_detected",
        "transcribed"
    ]

    language: str | None = None

    summary: IntegrationSummary

    scenes: list[IntegratedScene] = Field(
        min_length=1
    )

    dialogue: list[IntegratedDialogue] = Field(
        default_factory=list
    )

    warnings: list[str] = Field(
        default_factory=list
    )

    review_required: Literal[True] = True

    generated_at: datetime

    @model_validator(mode="after")
    def validate_integration(self):

        expected_frame = 0

        previous_time = 0.0

        dialogue_lookup = {
            segment.segment_id: segment
            for segment in self.dialogue
        }

        if len(dialogue_lookup) != len(self.dialogue):

            raise ValueError(
                "Duplicate integrated dialogue ID"
            )

        referenced_scenes = {
            segment_id: []
            for segment_id in dialogue_lookup
        }

        for number, scene in enumerate(
            self.scenes,
            start=1
        ):

            if scene.scene_number != number:

                raise ValueError(
                    "Integrated scene order is invalid"
                )

            if scene.start_frame != expected_frame:

                raise ValueError(
                    "Scene frame coverage is invalid"
                )

            if not math.isclose(
                scene.start_time,
                previous_time,
                abs_tol=0.002
            ):

                raise ValueError(
                    "Scene timestamp coverage is invalid"
                )

            if not math.isclose(
                scene.end_time,

                scene.end_frame / self.fps,

                abs_tol=0.002
            ):

                raise ValueError(
                    "Scene timestamp and FPS mismatch"
                )

            expected_frame = scene.end_frame

            previous_time = scene.end_time

            seen_references = set()

            for reference in scene.dialogue_refs:

                segment = dialogue_lookup.get(
                    reference.segment_id
                )

                if segment is None:

                    raise ValueError(
                        "Unknown integrated dialogue reference"
                    )

                if reference.segment_id in seen_references:

                    raise ValueError(
                        "Duplicate dialogue reference"
                    )

                seen_references.add(
                    reference.segment_id
                )

                expected_start = max(
                    scene.start_time,
                    segment.start_time
                )

                expected_end = min(
                    scene.end_time,
                    segment.end_time
                )

                if (
                    expected_end <= expected_start

                    or abs(
                        reference.overlap_start
                        - expected_start
                    ) > 0.002

                    or abs(
                        reference.overlap_end
                        - expected_end
                    ) > 0.002
                ):

                    raise ValueError(
                        "Incorrect dialogue overlap"
                    )

                if reference.is_primary != (
                    scene.scene_number
                    == segment.primary_scene_number
                ):

                    raise ValueError(
                        "Incorrect primary dialogue assignment"
                    )

                referenced_scenes[
                    reference.segment_id
                ].append(
                    scene.scene_number
                )

        if expected_frame != self.decoded_frames:

            raise ValueError(
                "Incomplete frame coverage"
            )

        if not math.isclose(
            previous_time,

            self.duration_seconds,

            abs_tol=0.002
        ):

            raise ValueError(
                "Incomplete video timeline"
            )

        for segment in self.dialogue:

            expected_scenes = [

                scene.scene_number

                for scene in self.scenes

                if (
                    min(
                        scene.end_time,
                        segment.end_time
                    )

                    > max(
                        scene.start_time,
                        segment.start_time
                    )
                )
            ]

            if (
                referenced_scenes[segment.segment_id]
                != expected_scenes

                or segment.scene_numbers
                != expected_scenes
            ):

                raise ValueError(
                    "Dialogue scene references mismatch"
                )

        if self.audio_status == "transcribed" and not self.dialogue:

            raise ValueError(
                "Transcript data is missing"
            )

        if self.audio_status != "transcribed" and self.dialogue:

            raise ValueError(
                "Unexpected dialogue data"
            )

        expected_summary = (
            calculate_integration_summary(
                self.scenes,

                self.dialogue
            )
        )

        if self.summary != expected_summary:

            raise ValueError(
                "Integration summary mismatch"
            )

        return self


class SceneIntegrationStatus(BaseModel):

    video_id: str

    status: Literal[
        "blocked",
        "ready",
        "completed",
        "outdated"
    ]

    can_build: bool

    prerequisites: list[StagePrerequisite]

    source_runs: SourceRunIds | None = None

    integration_run_id: str | None = None

    summary: IntegrationSummary | None = None

    message: str

    updated_at: datetime | None = None