
import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parents[2]

load_dotenv(BASE_DIR / ".env")

# Storage directories
STORAGE_DIR = BASE_DIR / "storage"

UPLOAD_DIR = STORAGE_DIR / "uploads"

FRAMES_DIR = STORAGE_DIR / "frames"

# MongoDB configuration
MONGODB_URI = (
    os.getenv("MONGODB_URI")
    or os.getenv("MONGO_URI")
    or os.getenv("MONGODB_URL")
    or "mongodb://localhost:27017"
)

DATABASE_NAME = (
    os.getenv("MONGODB_DB_NAME")
    or os.getenv("DATABASE_NAME")
    or "scriptvision_db"
)

# Frame extraction settings
DEFAULT_FRAME_INTERVAL = 1.0

MAX_EXTRACTED_FRAMES = 5000

JPEG_QUALITY = 90

THUMBNAIL_WIDTH = 320

THUMBNAIL_HEIGHT = 180

VIDEOS_COLLECTION = "videos"

JOBS_COLLECTION = "processing_jobs"

FRAMES_COLLECTION = "video_frames"


def initialize_processing_storage():
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    FRAMES_DIR.mkdir(parents=True, exist_ok=True)


initialize_processing_storage()
