from datetime import datetime
from typing import Literal

from pydantic import (
    BaseModel,
    Field,
    model_validator
)

class AudioProcessingRequest(BaseModel):

    language: str = Field(
        default="auto",
        pattern=r"^(auto|[a-z]{2,3})$"
    )

class WordTimestamp(BaseModel):

    text: str = Field(
        min_length=1,
        max_length=200
    )

    start_time: float = Field(
        ge=0,
        allow_inf_nan=False
    )

    end_time: float = Field(
        gt=0,
        allow_inf_nan=False
    )

    probability: float | None = Field(
        default=None,
        ge=0,
        le=1
    )

    @model_validator(mode="after")
    def validate_times(self):

        if self.end_time <= self.start_time:

            raise ValueError(
                "Invalid word timestamp"
            )

        return self

class TranscriptSegment(BaseModel):

    segment_id: str

    start_time: float = Field(
        ge=0,
        allow_inf_nan=False
    )

    end_time: float = Field(
        gt=0,
        allow_inf_nan=False
    )

    text: str = Field(
        min_length=1,
        max_length=2000
    )

    speaker_id: None = None

    speaker_status: Literal[
        "unknown"
    ] = "unknown"

    avg_logprob: float | None = Field(
        default=None,
        allow_inf_nan=False
    )

    no_speech_probability: float | None = Field(
        default=None,
        ge=0,
        le=1
    )

    words: list[WordTimestamp] = Field(
        default_factory=list,
        max_length=500
    )

    review_required: Literal[True] = True

    warnings: list[str] = Field(
        default_factory=list
    )

    @model_validator(mode="after")
    def validate_segment(self):

        if self.end_time <= self.start_time:

            raise ValueError(
                "Invalid transcript segment duration"
            )

        for word in self.words:

            if (
                word.start_time < self.start_time - 0.001

                or word.end_time > self.end_time + 0.001
            ):

                raise ValueError(
                    "Word timestamp outside transcript segment"
                )

        return self

class SceneDialogueReference(BaseModel):

    segment_id: str

    overlap_start: float = Field(
        ge=0,
        allow_inf_nan=False
    )

    overlap_end: float = Field(
        gt=0,
        allow_inf_nan=False
    )

    @model_validator(mode="after")
    def validate_overlap(self):

        if self.overlap_end <= self.overlap_start:

            raise ValueError(
                "Invalid dialogue overlap"
            )

        return self

class SceneAudioObservation(BaseModel):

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

    segment_refs: list[SceneDialogueReference] = Field(
        default_factory=list
    )

class AudioProcessingSummary(BaseModel):

    scene_count: int = Field(
        ge=1
    )

    segment_count: int = Field(
        ge=0
    )

    word_count: int = Field(
        ge=0
    )

    scenes_with_dialogue: int = Field(
        ge=0
    )

    cross_scene_segment_count: int = Field(
        ge=0
    )

    discarded_segment_count: int = Field(
        default=0,
        ge=0
    )

class AudioProcessingResult(BaseModel):

    video_id: str

    scene_run_id: str

    model_name: str

    requested_language: str

    language: str | None = None

    language_source: Literal[
        "auto",
        "requested",
        "unavailable"
    ] = "unavailable"

    audio_status: Literal[
        "no_audio",
        "no_speech_detected",
        "transcribed"
    ]

    audio_stream_present: bool

    audio_duration_seconds: float = Field(
        ge=0,
        allow_inf_nan=False
    )

    video_duration_seconds: float = Field(
        gt=0,
        allow_inf_nan=False
    )

    audio_alignment_source: str | None = None

    sample_rate_hz: Literal[16000] = 16000

    summary: AudioProcessingSummary

    segments: list[TranscriptSegment] = Field(
        default_factory=list
    )

    items: list[SceneAudioObservation]

    warnings: list[str] = Field(
        default_factory=list
    )

    @model_validator(mode="after")
    def validate_result(self):

        if len(self.items) != self.summary.scene_count:

            raise ValueError(
                "Scene count mismatch"
            )

        if len(self.segments) != self.summary.segment_count:

            raise ValueError(
                "Segment count mismatch"
            )

        if self.audio_status == "transcribed" and not self.segments:

            raise ValueError(
                "Transcribed result must contain segments"
            )

        if self.audio_status != "transcribed" and self.segments:

            raise ValueError(
                "Unexpected transcript segments"
            )

        if self.audio_status == "no_audio":

            if self.audio_stream_present:

                raise ValueError(
                    "Inconsistent audio status"
                )

        elif not self.audio_stream_present:

            raise ValueError(
                "Audio stream is missing"
            )

        if (
            self.audio_duration_seconds
            > self.video_duration_seconds + 0.002
        ):

            raise ValueError(
                "Audio exceeds video timeline"
            )

        segment_lookup = {
            segment.segment_id: segment
            for segment in self.segments
        }

        if len(segment_lookup) != len(self.segments):

            raise ValueError(
                "Duplicate segment IDs"
            )

        word_count = sum(
            len(segment.words)
            for segment in self.segments
        )

        if word_count != self.summary.word_count:

            raise ValueError(
                "Word count mismatch"
            )

        reference_counts = {
            segment_id: 0
            for segment_id in segment_lookup
        }

        for segment in self.segments:

            if (
                segment.end_time
                > self.audio_duration_seconds + 0.002
            ):

                raise ValueError(
                    "Transcript exceeds audio duration"
                )

        for scene in self.items:

            if scene.end_time <= scene.start_time:

                raise ValueError(
                    "Invalid scene duration"
                )

            seen_ids = set()

            for reference in scene.segment_refs:

                segment = segment_lookup.get(
                    reference.segment_id
                )

                if segment is None:

                    raise ValueError(
                        "Unknown transcript reference"
                    )

                if reference.segment_id in seen_ids:

                    raise ValueError(
                        "Duplicate scene transcript reference"
                    )

                seen_ids.add(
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
                    abs(
                        reference.overlap_start
                        - expected_start
                    ) > 0.002

                    or abs(
                        reference.overlap_end
                        - expected_end
                    ) > 0.002
                ):

                    raise ValueError(
                        "Invalid scene transcript overlap"
                    )

                reference_counts[
                    reference.segment_id
                ] += 1

        if any(
            count == 0
            for count in reference_counts.values()
        ):

            raise ValueError(
                "Transcript segment is not linked to a scene"
            )

        scenes_with_dialogue = sum(
            bool(scene.segment_refs)
            for scene in self.items
        )

        if (
            scenes_with_dialogue
            != self.summary.scenes_with_dialogue
        ):

            raise ValueError(
                "Dialogue scene count mismatch"
            )

        cross_scene_count = sum(
            count > 1
            for count in reference_counts.values()
        )

        if (
            cross_scene_count
            != self.summary.cross_scene_segment_count
        ):

            raise ValueError(
                "Cross-scene count mismatch"
            )

        return self

class AudioProcessingStatus(BaseModel):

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

    model_name: str | None = None

    requested_language: str | None = None

    summary: AudioProcessingSummary | None = None

    error_message: str | None = None

    updated_at: datetime | None = None