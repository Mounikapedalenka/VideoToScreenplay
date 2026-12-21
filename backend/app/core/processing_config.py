from pathlib import Path

from app.config.settings import settings


BASE_DIR = Path(__file__).resolve().parents[2]


# ----------------------------------------
# Storage configuration
# ----------------------------------------

STORAGE_DIR = settings.STORAGE_DIR

UPLOAD_DIR = STORAGE_DIR / "uploads"

FRAMES_DIR = STORAGE_DIR / "frames"


# ----------------------------------------
# MongoDB configuration
# ----------------------------------------

MONGODB_URI = (
    settings.MONGODB_URI.get_secret_value()
)

DATABASE_NAME = settings.MONGODB_DATABASE


# ----------------------------------------
# Frame extraction configuration
# ----------------------------------------

DEFAULT_FRAME_INTERVAL = 1.0

MAX_EXTRACTED_FRAMES = 5000

JPEG_QUALITY = 90

THUMBNAIL_WIDTH = 320

THUMBNAIL_HEIGHT = 180


# ----------------------------------------
# MongoDB collection names
# ----------------------------------------

VIDEOS_COLLECTION = "videos"

JOBS_COLLECTION = "processing_jobs"

FRAMES_COLLECTION = "video_frames"


# ----------------------------------------
# Initialize processing storage
# ----------------------------------------

def initialize_processing_storage():

    UPLOAD_DIR.mkdir(
        parents=True,
        exist_ok=True
    )

    FRAMES_DIR.mkdir(
        parents=True,
        exist_ok=True
    )


initialize_processing_storage()