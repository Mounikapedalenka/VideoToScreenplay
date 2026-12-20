from app.config.settings import settings
from app.config.logging import logger


UPLOAD_DIR = settings.STORAGE_DIR / "uploads"

FRAME_DIR = settings.STORAGE_DIR / "frames"

AUDIO_DIR = settings.STORAGE_DIR / "audio"

SCREENPLAY_DIR = settings.STORAGE_DIR / "screenplays"

TEMP_DIR = settings.STORAGE_DIR / "temp"


STORAGE_DIRECTORIES = {
    "uploads": UPLOAD_DIR,
    "frames": FRAME_DIR,
    "audio": AUDIO_DIR,
    "screenplays": SCREENPLAY_DIR,
    "temp": TEMP_DIR
}


def initialize_storage():

    for name, directory in STORAGE_DIRECTORIES.items():

        directory.mkdir(
            parents=True,
            exist_ok=True
        )

        logger.debug(
            "Storage directory initialized: %s",
            name
        )

    logger.info(
        "All storage directories initialized successfully"
    )


def get_storage_status():

    return {
        name: directory.is_dir()
        for name, directory
        in STORAGE_DIRECTORIES.items()
    }