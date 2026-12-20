from pydantic import BaseModel, Field

from app.models.base import BaseDocument

from app.models.enums import ScreenplayStatus

class ScreenplayDialogue(BaseModel):

    character: str = "UNKNOWN SPEAKER"

    dialogue: str

class ScreenplayScene(BaseModel):

    scene_number: int = Field(ge=1)

    heading: str

    action: str

    dialogue: list[ScreenplayDialogue] = Field(
        default_factory=list
    )

    source_scene_ids: list[str] = Field(
        default_factory=list
    )

class ScreenplayDocument(BaseDocument):

    video_id: str

    title: str

    content: str = ""

    scenes: list[ScreenplayScene] = Field(
        default_factory=list
    )

    revision: int = Field(
        default=1,
        ge=1
    )

    status: ScreenplayStatus = (
        ScreenplayStatus.DRAFT
    )

    model_name: str | None = None

    validation_score: float | None = Field(
        default=None,
        ge=0,
        le=1
    )

    validation_errors: list[str] = Field(
        default_factory=list
    )