from pathlib import Path

from app.config.settings import settings


BASE_DIR = Path(__file__).resolve().parents[2]


# -----------------------------------------
# Shared storage configuration
# -----------------------------------------

STORAGE_DIR = settings.STORAGE_DIR

UPLOAD_DIR = STORAGE_DIR / "uploads"

FRAMES_DIR = STORAGE_DIR / "frames"


# -----------------------------------------
# MongoDB configuration
# -----------------------------------------

MONGODB_URI = (
    settings.MONGODB_URI.get_secret_value()
)

DATABASE_NAME = settings.MONGODB_DATABASE


# -----------------------------------------
# Frame extraction settings
# -----------------------------------------

DEFAULT_FRAME_INTERVAL = 1.0

MAX_EXTRACTED_FRAMES = (
    settings.MAX_EXTRACTED_FRAMES
)

JPEG_QUALITY = settings.FRAME_JPEG_QUALITY

THUMBNAIL_WIDTH = 320

THUMBNAIL_HEIGHT = 180


# -----------------------------------------
# Collection names
# -----------------------------------------

VIDEOS_COLLECTION = "videos"

JOBS_COLLECTION = "processing_jobs"

FRAMES_COLLECTION = "video_frames"


# -----------------------------------------
# GridFS bucket names
# -----------------------------------------

VIDEO_GRIDFS_BUCKET = "video_uploads"

FRAME_GRIDFS_BUCKET = "frame_uploads"


# -----------------------------------------
# Initialize storage directories
# -----------------------------------------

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