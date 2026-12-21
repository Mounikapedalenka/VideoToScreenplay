from pydantic import Field

from app.models.base import BaseDocument
from app.models.enums import VideoStatus
from typing import Literal
class VideoDocument(BaseDocument):
    owner_id: str | None = None
    title: str = Field(
        min_length=1,
        max_length=150
    )
    

    original_filename: str = Field(
        min_length=1,
        max_length=255
    )

    stored_filename: str | None = None

    file_path: str | None = None
    storage_backend: Literal[
        "local",
        "gridfs"
    ] = "local"

    gridfs_file_id: str | None = None

    file_size_bytes: int = Field(gt=0)

    duration_seconds: float = Field(
        gt=0,
        allow_inf_nan=False
    )

    mime_type: str = "video/mp4"

    width: int | None = Field(
        default=None,
        gt=0
    )

    height: int | None = Field(
        default=None,
        gt=0
    )

    fps: float | None = Field(
        default=None,
        gt=0,
        allow_inf_nan=False
    )

    total_frames: int | None = Field(
        default=None,
        ge=0
    )

    video_codec: str | None = None

    audio_codec: str | None = None

    has_audio: bool = False

    format_name: str | None = None

    bitrate: int | None = Field(
        default=None,
        ge=0
    )

    status: VideoStatus = VideoStatus.REGISTERED

    metadata_verified: bool = False

    error_message: str | None = None