from pydantic import BaseModel, Field

class MediaMetadata(BaseModel):

    duration_seconds: float = Field(
        gt=0,
        allow_inf_nan=False
    )

    width: int = Field(gt=0)

    height: int = Field(gt=0)

    fps: float = Field(
        gt=0,
        allow_inf_nan=False
    )

    total_frames: int | None = Field(
        default=None,
        ge=0
    )

    video_codec: str

    audio_codec: str | None = None

    has_audio: bool = False

    format_name: str

    bitrate: int | None = Field(
        default=None,
        ge=0
    )