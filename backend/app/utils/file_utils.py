from pathlib import Path
from uuid import uuid4

from app.core.exceptions import (
    BadRequestException
)

def sanitize_filename(filename: str) -> str:

    if not filename:

        raise BadRequestException(
            "Video filename is required"
        )

    filename = filename.replace("\\", "/")

    filename = filename.split("/")[-1].strip()

    if (
        not filename
        or filename in {".", ".."}
        or len(filename) > 255
        or any(ord(char) < 32 for char in filename)
        or "\x7f" in filename
    ):

        raise BadRequestException(
            "Invalid video filename"
        )

    return filename

def is_mp4_filename(filename: str) -> bool:

    return Path(filename).suffix.lower() == ".mp4"

def generate_video_filename() -> str:

    return f"{uuid4().hex}.mp4"

def resolve_safe_path(
    directory: Path,
    filename: str
) -> Path:

    root = directory.resolve()

    target = (root / filename).resolve()

    if target.parent != root:

        raise BadRequestException(
            "Invalid file path"
        )

    return target

def has_mp4_signature(path: Path) -> bool:

    with path.open("rb") as file:

        header = file.read(12)

    return (
        len(header) >= 12
        and header[4:8] == b"ftyp"
    )