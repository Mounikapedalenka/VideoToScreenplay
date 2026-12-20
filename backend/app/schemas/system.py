from pydantic import BaseModel, Field

class SystemInfo(BaseModel):

    application: str

    version: str

    environment: str

    development_stage: int

    total_stages: int

    supported_video_formats: list[str]

    supported_export_formats: list[str]

    max_upload_size_mb: int

    max_video_duration_seconds: int

    video_upload_enabled: bool

    ai_processing_enabled: bool

    export_enabled: bool


class StorageInfo(BaseModel):

    initialized: bool

    directories: dict[str, bool]


class VideoMetadataInput(BaseModel):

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


class VideoMetadataResult(BaseModel):

    valid: bool

    filename: str

    size_bytes: int

    duration_seconds: float