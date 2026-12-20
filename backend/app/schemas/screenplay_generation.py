import math

from datetime import datetime

from typing import (
    Annotated,
    Literal
)

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator
)

from app.schemas.scene_integration import (
    SourceRunIds
)

class ScreenplayGenerationRequest(BaseModel):

    title_override: str | None = Field(
        default=None,
        max_length=80
    )

    @field_validator("title_override")
    @classmethod
    def validate_title(cls, value):

        if value is None:
            return None

        value = " ".join(
            value.split()
        )

        return value or None

class ModelTitlePlan(BaseModel):

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True
    )

    title: str = Field(
        min_length=1,
        max_length=80
    )

    @field_validator("title")
    @classmethod
    def validate_title(cls, value):

        if any(
            ord(character) < 32

            for character in value
        ):

            raise ValueError(
                "Title must be a single line"
            )

        return value

class ModelParagraphPlan(BaseModel):

    model_config = ConfigDict(
        extra="forbid"
    )

    paragraphs: list[list[str]] = Field(
        min_length=1,
        max_length=12
    )

class ScreenplayActionBlock(BaseModel):

    type: Literal["action"] = "action"

    block_id: str

    anchor_time: float = Field(
        ge=0,
        allow_inf_nan=False
    )

    text: str = Field(
        min_length=1,
        max_length=4000
    )

    source_ids: list[str] = Field(
        min_length=1
    )

    evidence_frame_ids: list[str] = Field(
        min_length=1
    )

    review_required: Literal[True] = True

class ScreenplayDialogueBlock(BaseModel):

    type: Literal["dialogue"] = "dialogue"

    block_id: str

    segment_id: str

    anchor_time: float = Field(ge=0)

    start_time: float = Field(ge=0)

    end_time: float = Field(gt=0)

    speaker: Literal[
        "UNKNOWN SPEAKER"
    ] = "UNKNOWN SPEAKER"

    speaker_id: None = None

    text: str = Field(
        min_length=1,
        max_length=2000
    )

    scene_numbers: list[int] = Field(
        min_length=1
    )

    crosses_scene_boundary: bool

    review_required: Literal[True] = True

    @model_validator(mode="after")
    def validate_dialogue(self):

        if self.end_time <= self.start_time:

            raise ValueError(
                "Invalid dialogue timestamps"
            )

        if not (
            self.start_time
            <= self.anchor_time
            < self.end_time
        ):

            raise ValueError(
                "Invalid dialogue anchor"
            )

        if (
            self.crosses_scene_boundary
            != (len(self.scene_numbers) > 1)
        ):

            raise ValueError(
                "Dialogue continuation mismatch"
            )

        return self

ScreenplayBlock = Annotated[
    ScreenplayActionBlock | ScreenplayDialogueBlock,

    Field(discriminator="type")
]

class ScreenplayScene(BaseModel):

    scene_number: int = Field(ge=1)

    start_time: float = Field(
        ge=0,
        allow_inf_nan=False
    )

    end_time: float = Field(
        gt=0,
        allow_inf_nan=False
    )

    heading: str = Field(
        min_length=1,
        max_length=250
    )

    setting_type: Literal[
        "interior",
        "exterior",
        "uncertain"
    ]

    location_hint: str | None = None

    time_of_day: None = None

    character_ids: list[str] = Field(
        default_factory=list
    )

    blocks: list[ScreenplayBlock] = Field(
        default_factory=list
    )

    continued_dialogue_ids: list[str] = Field(
        default_factory=list
    )

    layout_source: Literal[
        "llm",
        "fallback",
        "not_needed"
    ]

    missing_visual: bool

    review_flags: list[str] = Field(
        default_factory=list
    )

    review_required: Literal[True] = True

    @model_validator(mode="after")
    def validate_scene(self):

        if self.end_time <= self.start_time:

            raise ValueError(
                "Invalid screenplay scene duration"
            )

        previous_anchor = self.start_time

        block_ids = set()

        source_ids = set()

        action_count = 0

        for block in self.blocks:

            if block.block_id in block_ids:

                raise ValueError(
                    "Duplicate screenplay block"
                )

            block_ids.add(
                block.block_id
            )

            if (
                block.anchor_time
                < previous_anchor - 0.002

                or block.anchor_time
                >= self.end_time + 0.002
            ):

                raise ValueError(
                    "Screenplay block is out of order"
                )

            previous_anchor = (
                block.anchor_time
            )

            if block.type == "action":

                action_count += 1

                for source_id in block.source_ids:

                    if source_id in source_ids:

                        raise ValueError(
                            "Duplicate action source"
                        )

                    source_ids.add(
                        source_id
                    )

            else:

                if (
                    block.scene_numbers[0]
                    != self.scene_number
                ):

                    raise ValueError(
                        "Dialogue must appear "
                        "in its primary scene"
                    )

        if self.missing_visual != (
            action_count == 0
        ):

            raise ValueError(
                "Visual availability mismatch"
            )

        return self

class ScreenplaySummary(BaseModel):

    scene_count: int = Field(ge=1)

    action_block_count: int = Field(ge=0)

    dialogue_block_count: int = Field(ge=0)

    scenes_missing_visual: int = Field(ge=0)

    llm_formatted_scene_count: int = Field(ge=0)

    fallback_scene_count: int = Field(ge=0)

def calculate_screenplay_summary(
    scenes: list[ScreenplayScene]
):

    return ScreenplaySummary(
        scene_count=len(scenes),

        action_block_count=sum(
            block.type == "action"

            for scene in scenes

            for block in scene.blocks
        ),

        dialogue_block_count=sum(
            block.type == "dialogue"

            for scene in scenes

            for block in scene.blocks
        ),

        scenes_missing_visual=sum(
            scene.missing_visual

            for scene in scenes
        ),

        llm_formatted_scene_count=sum(
            scene.layout_source == "llm"

            for scene in scenes
        ),

        fallback_scene_count=sum(
            scene.layout_source == "fallback"

            for scene in scenes
        )
    )

class ScreenplayGenerationResult(BaseModel):

    schema_version: Literal["1.0"] = "1.0"

    video_id: str

    generation_run_id: str

    integration_run_id: str

    source_runs: SourceRunIds

    title: str = Field(
        min_length=1,
        max_length=80
    )

    title_source: Literal[
        "llm",
        "user",
        "video_title_fallback"
    ]

    model_name: str

    duration_seconds: float = Field(
        gt=0,
        allow_inf_nan=False
    )

    language: str | None = None

    summary: ScreenplaySummary

    scenes: list[ScreenplayScene] = Field(
        min_length=1
    )

    screenplay_text: str = Field(
        min_length=1
    )

    draft_status: Literal[
        "generated"
    ] = "generated"

    review_required: Literal[True] = True

    warnings: list[str] = Field(
        default_factory=list
    )

    generated_at: datetime

    @model_validator(mode="after")
    def validate_screenplay(self):

        previous_end = 0.0

        dialogue_ids = set()

        for number, scene in enumerate(
            self.scenes,

            start=1
        ):

            if scene.scene_number != number:

                raise ValueError(
                    "Invalid screenplay scene order"
                )

            if not math.isclose(
                scene.start_time,

                previous_end,

                abs_tol=0.002
            ):

                raise ValueError(
                    "Screenplay timeline mismatch"
                )

            previous_end = scene.end_time

            for block in scene.blocks:

                if block.type == "dialogue":

                    if block.segment_id in dialogue_ids:

                        raise ValueError(
                            "Duplicate screenplay dialogue"
                        )

                    dialogue_ids.add(
                        block.segment_id
                    )

        if not math.isclose(
            previous_end,

            self.duration_seconds,

            abs_tol=0.002
        ):

            raise ValueError(
                "Incomplete screenplay timeline"
            )

        expected_summary = (
            calculate_screenplay_summary(
                self.scenes
            )
        )

        if self.summary != expected_summary:

            raise ValueError(
                "Screenplay summary mismatch"
            )

        return self

class ScreenplayGenerationStatus(BaseModel):

    video_id: str

    run_id: str | None = None

    integration_run_id: str | None = None

    status: Literal[
        "blocked",
        "ready",
        "pending",
        "running",
        "completed",
        "failed",
        "outdated"
    ]

    can_start: bool = False

    progress: int = Field(
        default=0,
        ge=0,
        le=100
    )

    phase: str = "idle"

    message: str = ""

    title: str | None = None

    model_name: str | None = None

    summary: ScreenplaySummary | None = None

    error_message: str | None = None

    updated_at: datetime | None = None