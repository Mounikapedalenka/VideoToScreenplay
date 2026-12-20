from pydantic import (
    BaseModel,
    Field,
    model_validator
)

from app.models.base import BaseDocument

class CharacterObservation(BaseModel):

    track_id: str

    label: str = "Unknown character"

    confidence: float | None = Field(
        default=None,
        ge=0,
        le=1
    )

class ObjectObservation(BaseModel):

    label: str

    confidence: float | None = Field(
        default=None,
        ge=0,
        le=1
    )

class DialogueSegment(BaseModel):

    speaker: str = "UNKNOWN SPEAKER"

    text: str

    start_time: float = Field(
        ge=0,
        allow_inf_nan=False
    )

    end_time: float = Field(
        gt=0,
        allow_inf_nan=False
    )

    @model_validator(mode="after")
    def validate_timestamps(self):

        if self.end_time <= self.start_time:

            raise ValueError(
                "Dialogue end time must exceed start time"
            )

        return self

class SceneDocument(BaseDocument):

    video_id: str

    scene_number: int = Field(ge=1)

    start_time: float = Field(
        ge=0,
        allow_inf_nan=False
    )

    end_time: float = Field(
        gt=0,
        allow_inf_nan=False
    )

    location: str | None = None

    time_of_day: str | None = None

    scene_description: str | None = None

    characters: list[CharacterObservation] = Field(
        default_factory=list
    )

    objects: list[ObjectObservation] = Field(
        default_factory=list
    )

    actions: list[str] = Field(
        default_factory=list
    )

    dialogue: list[DialogueSegment] = Field(
        default_factory=list
    )

    keyframes: list[str] = Field(
        default_factory=list
    )

    @model_validator(mode="after")
    def validate_scene_times(self):

        if self.end_time <= self.start_time:

            raise ValueError(
                "Scene end time must exceed start time"
            )

        return self