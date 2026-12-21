
import math
from pathlib import Path

import cv2
from app.repositories.processing_repository import db

from app.services.processing_storage_service import (
    processing_storage_service
)
from app.core.processing_config import (
    BASE_DIR,
    UPLOAD_DIR,
    JPEG_QUALITY,
    THUMBNAIL_WIDTH,
    THUMBNAIL_HEIGHT,
    MAX_EXTRACTED_FRAMES,
)


def resolve_video_path(video):

    # -----------------------------------------
    # GridFS video storage
    # -----------------------------------------

    if video.get(
        "storage_backend"
    ) == "gridfs":

        return processing_storage_service.restore_video(
            database=db,

            video=video
        )

    # -----------------------------------------
    # Existing local video storage
    # -----------------------------------------

    storage = video.get(
        "storage"
    )

    if not isinstance(
        storage,
        dict
    ):

        storage = {}

    candidates = [
        video.get("file_path"),

        video.get("filepath"),

        video.get("video_path"),

        video.get("storage_path"),

        video.get("stored_filename"),

        video.get("filename"),

        video.get("file_name"),

        storage.get("path"),

        storage.get("filename")
    ]

    upload_root = UPLOAD_DIR.resolve()

    for candidate in candidates:

        if (
            not candidate

            or not isinstance(
                candidate,
                str
            )
        ):

            continue

        path = Path(candidate)

        possible_paths = [
            path,

            BASE_DIR / path,

            UPLOAD_DIR / path,

            UPLOAD_DIR / path.name
        ]

        for possible_path in possible_paths:

            resolved = possible_path.resolve()

            if not resolved.is_relative_to(
                upload_root
            ):

                continue

            if resolved.is_file():

                return resolved

    raise FileNotFoundError(
        "Uploaded video file was not found. "
        "Check the video storage configuration."
    )

def format_timestamp(seconds):
    total_ms = round(seconds * 1000)

    hours, remainder = divmod(
        total_ms, 3600000
    )

    minutes, remainder = divmod(
        remainder, 60000
    )

    secs, milliseconds = divmod(
        remainder, 1000
    )

    return (
        f"{hours:02d}:"
        f"{minutes:02d}:"
        f"{secs:02d}."
        f"{milliseconds:03d}"
    )


def get_video_metadata(video_path):

    capture = cv2.VideoCapture(
        str(video_path)
    )

    try:
        if not capture.isOpened():
            raise RuntimeError(
                "OpenCV could not open the video."
            )

        fps = capture.get(cv2.CAP_PROP_FPS)

        width = int(
            capture.get(cv2.CAP_PROP_FRAME_WIDTH)
        )

        height = int(
            capture.get(cv2.CAP_PROP_FRAME_HEIGHT)
        )

        total_frames = int(
            capture.get(cv2.CAP_PROP_FRAME_COUNT)
        )

        if not math.isfinite(fps) or fps <= 0:
            raise ValueError(
                "Invalid video frame rate."
            )

        if total_frames <= 0 or width <= 0 or height <= 0:
            raise ValueError(
                "Video metadata is unavailable."
            )

        duration = total_frames / fps

        return {
            "fps": round(fps, 3),
            "width": width,
            "height": height,
            "duration": round(duration, 3),
            "total_frames": total_frames,
            "resolution": f"{width} x {height}"
        }

    finally:
        capture.release()


def save_image(path, image):
    success, encoded = cv2.imencode(
        ".jpg",
        image,
        [
            cv2.IMWRITE_JPEG_QUALITY,
            JPEG_QUALITY
        ]
    )

    if not success:
        raise RuntimeError(
            f"Could not encode image: {path}"
        )

    # Supports Windows paths containing Unicode.
    Path(path).write_bytes(
        encoded.tobytes()
    )


def create_thumbnail(frame, output_path):

    height, width = frame.shape[:2]

    scale = min(
        THUMBNAIL_WIDTH / width,
        THUMBNAIL_HEIGHT / height,
        1.0
    )

    new_width = max(
        1, int(width * scale)
    )

    new_height = max(
        1, int(height * scale)
    )

    thumbnail = cv2.resize(
        frame,
        (new_width, new_height),
        interpolation=cv2.INTER_AREA
    )

    save_image(
        output_path,
        thumbnail
    )


def extract_frames(
    video_path,
    output_dir,
    metadata,
    interval_seconds=1.0,
    generate_thumbnails=True
):
    """
    Extract frames sequentially and yield each result.
    """

    output_dir = Path(output_dir)

    output_dir.mkdir(
        parents=True,
        exist_ok=True
    )

    thumbnail_dir = output_dir / "thumbnails"

    if generate_thumbnails:
        thumbnail_dir.mkdir(
            parents=True,
            exist_ok=True
        )

    fps = metadata["fps"]
    total_frames = metadata["total_frames"]

    frame_step = max(
        1,
        round(fps * interval_seconds)
    )

    estimated_frames = math.ceil(
        total_frames / frame_step
    )

    if estimated_frames > MAX_EXTRACTED_FRAMES:
        raise ValueError(
            "Too many frames requested. "
            "Increase the extraction interval."
        )

    capture = cv2.VideoCapture(
        str(video_path)
    )

    frame_index = 0
    extracted_count = 0

    try:
        if not capture.isOpened():
            raise RuntimeError(
                "Unable to open video."
            )

        while True:

            success, frame = capture.read()

            if not success:
                break

            if frame_index % frame_step == 0:

                if extracted_count >= MAX_EXTRACTED_FRAMES:
                    raise ValueError(
                        "Maximum frame limit exceeded."
                    )

                extracted_count += 1

                timestamp = frame_index / fps

                filename = (
                    f"frame_{extracted_count:06d}.jpg"
                )

                image_path = output_dir / filename

                save_image(
                    image_path,
                    frame
                )

                thumbnail_path = None

                if generate_thumbnails:

                    thumbnail_path = (
                        thumbnail_dir / filename
                    )

                    create_thumbnail(
                        frame,
                        thumbnail_path
                    )

                progress = min(
                    99,
                    int(
                        (frame_index + 1)
                        / total_frames * 100
                    )
                )

                yield {
                    "frame_number": extracted_count,
                    "source_frame_index": frame_index,
                    "timestamp": round(timestamp, 3),
                    "timestamp_formatted": (
                        format_timestamp(timestamp)
                    ),
                    "image_path": str(image_path),
                    "thumbnail_path": (
                        str(thumbnail_path)
                        if thumbnail_path
                        else None
                    ),
                    "width": frame.shape[1],
                    "height": frame.shape[0],
                    "progress": progress
                }

            frame_index += 1

        if extracted_count == 0:
            raise RuntimeError(
                "No frames could be extracted."
            )

        if frame_index < total_frames - 1:
            raise RuntimeError(
                "Video decoding ended earlier than expected."
            )

    finally:
        capture.release()
