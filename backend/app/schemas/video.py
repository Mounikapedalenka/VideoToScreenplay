from datetime import datetime

from pydantic import (
    BaseModel,
    Field,
    ConfigDict
)

from app.models.enums import VideoStatus

class VideoCreate(BaseModel):

    title: str = Field(
        min_length=1,
        max_length=150
    )

    filename: str = Field(
        min_length=1,
        max_length=255
    )

    size_bytes: int = Field(
        strict=True,
        gt=0
    )

    duration_seconds: float = Field(
        gt=0,
        allow_inf_nan=False
    )

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True
    )

class VideoUpdate(BaseModel):

    title: str = Field(
        min_length=1,
        max_length=150
    )

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True
    )

class VideoResponse(BaseModel):

    id: str

    title: str

    original_filename: str

    file_size_bytes: int

    duration_seconds: float

    mime_type: str
    storage_backend: str = "local"

    status: VideoStatus

    metadata_verified: bool

    width: int | None = None

    height: int | None = None

    fps: float | None = None

    total_frames: int | None = None

    video_codec: str | None = None

    audio_codec: str | None = None

    has_audio: bool = False

    format_name: str | None = None

    bitrate: int | None = None

    created_at: datetime

    updated_at: datetime

class VideoListResponse(BaseModel):

    items: list[VideoResponse]

    total: int

    page: int

    limit: int

    total_pages: int

class VideoDeleteResponse(BaseModel):

    id: str

    deleted: bool