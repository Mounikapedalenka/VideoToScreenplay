from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, SecretStr
from pydantic_settings import (
    BaseSettings,
    SettingsConfigDict,
)

BACKEND_DIR = Path(__file__).resolve().parents[2]
PROJECT_DIR = BACKEND_DIR.parent


class Settings(BaseSettings):

    APP_NAME: str = "AI Video-to-Screenplay Generator"
    APP_VERSION: str = "1.0.0"

    APP_ENV: Literal[
        "development",
        "testing",
        "production",
    ] = "development"

    HOST: str = "127.0.0.1"

    PORT: int = Field(
        default=8000,
        ge=1,
        le=65535,
    )

    API_PREFIX: str = "/api"

    FRONTEND_URL: str = "http://localhost:5173"

    LOG_LEVEL: Literal[
        "DEBUG",
        "INFO",
        "WARNING",
        "ERROR",
        "CRITICAL",
    ] = "INFO"

    MAX_UPLOAD_SIZE_MB: int = Field(
        default=100,
        gt=0,
    )

    MAX_VIDEO_DURATION_SECONDS: int = Field(
        default=60,
        gt=0,
    )

    STORAGE_DIR: Path = PROJECT_DIR / "storage"

    LOG_DIR: Path = BACKEND_DIR / "logs"

    # Video upload configuration
    MAX_VIDEO_WIDTH: int = Field(
        default=1920,
        gt=0,
    )
    GUEST_ACCESS_ENABLED: bool = False
    MAX_VIDEO_HEIGHT: int = Field(
        default=1080,
        gt=0,
    )

    UPLOAD_CHUNK_SIZE: int = Field(
        default=1024 * 1024,
        ge=4096,
        le=8 * 1024 * 1024,
    )

    FFMPEG_PATH: str = "ffmpeg"

    FFPROBE_PATH: str = "ffprobe"

    FFPROBE_TIMEOUT_SECONDS: int = Field(
        default=30,
        gt=0,
    )
    # Stage 5 - Video processing

    FRAME_EXTRACTION_INTERVAL: float = Field(
        default=0.5,
        ge=0.25,
        le=5.0
    )

    MAX_EXTRACTED_FRAMES: int = Field(
        default=240,
        ge=1,
        le=1000
    )

    FRAME_MAX_WIDTH: int = Field(
        default=1280,
        gt=0
    )

    FRAME_MAX_HEIGHT: int = Field(
        default=1280,
        gt=0
    )

    FRAME_JPEG_QUALITY: int = Field(
        default=90,
        ge=1,
        le=100
    )

    THUMBNAIL_WIDTH: int = Field(
        default=640,
        gt=0
    )

    MAX_DECODED_FRAMES: int = Field(
        default=20000,
        gt=0
    )

    FRAME_PROCESSING_TIMEOUT_SECONDS: int = Field(
        default=180,
        gt=0
    )
    # Stage 6 - Scene Detection

    SCENE_THRESHOLD: float = Field(
        default=27,
        ge=5,
        le=100,
        allow_inf_nan=False
    )

    SCENE_MIN_SECONDS: float = Field(
        default=0.5,
        ge=0.25,
        le=5,
        allow_inf_nan=False
    )

    SCENE_MAX_DECODED_FRAMES: int = Field(
        default=18000,
        ge=1
    )

    SCENE_MAX_FPS: float = Field(
        default=240,
        gt=0,
        allow_inf_nan=False
    )

    SCENE_MAX_SHOTS: int = Field(
        default=300,
        ge=1,
        le=1000
    )
        # Stage 7 - Object and character detection

    OBJECT_MODEL_NAME: str = "yolo11n.pt"

    OBJECT_DEVICE: str = "cpu"

    OBJECT_CONFIDENCE: float = Field(
        default=0.25,
        ge=0.1,
        le=0.9
    )

    OBJECT_IOU_THRESHOLD: float = Field(
        default=0.45,
        ge=0.1,
        le=0.9
    )

    OBJECT_IMAGE_SIZE: int = Field(
        default=320,
        ge=320,
        le=1280
    )

    OBJECT_MAX_DETECTIONS_PER_FRAME: int = Field(
        default=100,
        ge=1,
        le=300
    )

    OBJECT_MAX_TRACKS_PER_SCENE: int = Field(
        default=100,
        ge=1,
        le=200
    )

    OBJECT_MAX_DECODED_FRAMES: int = Field(
        default=18000,
        gt=0,
        le=20000
    )

    OBJECT_PROCESSING_TIMEOUT_SECONDS: int = Field(
        default=1800,
        gt=0
    )
    OBJECT_TARGET_FPS: float = Field(
    default=3.0,
    ge=1.0,
    le=30.0,
    allow_inf_nan=False
)
        # Stage 8 - Video understanding

    VLM_MODEL_NAME: Literal[
        "HuggingFaceTB/SmolVLM2-500M-Video-Instruct",
        "Qwen/Qwen2.5-VL-3B-Instruct"
    ] = "HuggingFaceTB/SmolVLM2-500M-Video-Instruct"

    VLM_DEVICE: Literal[
        "cpu",
        "cuda"
    ] = "cpu"

    VLM_FRAMES_PER_SCENE: int = Field(
        default=4,
        ge=1,
        le=8
    )

    VLM_MAX_IMAGE_SIZE: int = Field(
        default=512,
        ge=224,
        le=1024
    )

    VLM_MAX_NEW_TOKENS: int = Field(
        default=384,
        ge=128,
        le=1024
    )

    VLM_PROCESSING_TIMEOUT_SECONDS: int = Field(
        default=1800,
        gt=0
    )
        # Stage 9 - Audio processing

    WHISPER_MODEL_NAME: Literal[
        "tiny",
        "base",
        "small",
        "medium",
        "turbo"
    ] = "base"

    WHISPER_DEVICE: Literal[
        "cpu",
        "cuda"
    ] = "cpu"

    AUDIO_FFMPEG_TIMEOUT_SECONDS: int = Field(
        default=120,
        gt=0
    )

    AUDIO_PROCESSING_TIMEOUT_SECONDS: int = Field(
        default=1800,
        gt=0
    )

    AUDIO_MAX_TRANSCRIPT_SEGMENTS: int = Field(
        default=500,
        ge=1,
        le=1000
    )
        # Stage 11 - AI screenplay generation

    SCREENPLAY_LLM_MODEL: Literal[
        "Qwen/Qwen2.5-0.5B-Instruct",
        "Qwen/Qwen2.5-1.5B-Instruct",
        "Qwen/Qwen2.5-3B-Instruct"
    ] = "Qwen/Qwen2.5-0.5B-Instruct"

    SCREENPLAY_LLM_DEVICE: Literal[
        "cpu",
        "cuda"
    ] = "cpu"

    SCREENPLAY_MAX_INPUT_TOKENS: int = Field(
        default=4096,
        ge=1024,
        le=8192
    )

    SCREENPLAY_MAX_NEW_TOKENS: int = Field(
        default=256,
        ge=64,
        le=1024
    )

    SCREENPLAY_GENERATION_TIMEOUT_SECONDS: int = Field(
        default=1800,
        gt=0
    )
    # MongoDB configuration
    MONGODB_URI: SecretStr = SecretStr(
        "mongodb://127.0.0.1:27017"
    )

    MONGODB_DATABASE: str = "scriptvision_db"

    MONGODB_SERVER_SELECTION_TIMEOUT_MS: int = Field(
        default=15000,
        gt=0,
    )

    MONGODB_CONNECT_TIMEOUT_MS: int = Field(
        default=15000,
        gt=0,
    )

    MONGODB_OPERATION_TIMEOUT_MS: int = Field(
    default=30000,
    ge=1000
)
    MONGODB_MAX_POOL_SIZE: int = Field(
        default=20,
        gt=0,
    )
    # Stage 16.1 - Hybrid video storage

    VIDEO_STORAGE_BACKEND: Literal[
        "local",
        "gridfs",
    ] = "local"
    # Stage 16.1B - Frame storage

    FRAME_STORAGE_BACKEND: Literal[
    "local",
    "gridfs"
    ] = "local"

    FRAME_GRIDFS_MAX_TOTAL_MB: int = Field(
    default=100,
    gt=0,
    le=200
    )

    FRAME_GRIDFS_MAX_IMAGE_MB: int = Field(
    default=4,
    gt=0,
    le=8
    )
    GRIDFS_MAX_TOTAL_MB: int = Field(
        default=200,
        gt=0,
        le=300,
    )
# -----------------------------------------
# Stage 16.2 - Authentication
# -----------------------------------------

    AUTH_ENABLED: bool = False

    DEMO_ACCESS_KEY: SecretStr = SecretStr("")

    AUTH_JWT_SECRET: SecretStr = SecretStr("")

    AUTH_TOKEN_MINUTES: int = Field(
    default=120,
    ge=5,
    le=1440
    )

# -----------------------------------------
# Stage 16.2 - Processing mode
# -----------------------------------------

    PROCESSING_MODE: Literal[
    "local",
    "hybrid"
    ] = "local"

# -----------------------------------------
# Stage 16.3 - Local worker
# -----------------------------------------

    WORKER_POLL_SECONDS: float = Field(
    default=3.0,
    ge=1.0,
    le=30.0
    )

    DATABASE_REQUIRED: bool = False

    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def is_development(self) -> bool:
        return self.APP_ENV == "development"

    @property
    def is_production(self) -> bool:
        return self.APP_ENV == "production"

    @property
    def max_upload_size_bytes(self) -> int:
        return self.MAX_UPLOAD_SIZE_MB * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()