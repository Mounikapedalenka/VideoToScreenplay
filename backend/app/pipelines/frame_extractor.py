import json
import math
import time

from pathlib import Path
from typing import Callable

import cv2

from app.config.settings import settings

from app.schemas.processing import (
    FrameMetadata,
    FrameManifest
)


class FrameExtractionError(Exception):
    pass


def format_timestamp(seconds: float) -> str:

    total_ms = max(
        0,
        round(seconds * 1000)
    )

    hours, remainder = divmod(
        total_ms,
        3600000
    )

    minutes, remainder = divmod(
        remainder,
        60000
    )

    secs, milliseconds = divmod(
        remainder,
        1000
    )

    return (
        f"{hours:02d}:"
        f"{minutes:02d}:"
        f"{secs:02d}."
        f"{milliseconds:03d}"
    )


def resize_frame(
    frame,
    max_width: int,
    max_height: int
):

    height, width = frame.shape[:2]

    scale = min(
        max_width / width,
        max_height / height,
        1.0
    )

    if scale == 1.0:
        return frame

    new_width = max(
        1,
        round(width * scale)
    )

    new_height = max(
        1,
        round(height * scale)
    )

    return cv2.resize(
        frame,
        (new_width, new_height),
        interpolation=cv2.INTER_AREA
    )


def save_jpeg(
    frame,
    path: Path,
    quality: int
):

    success, encoded = cv2.imencode(
        ".jpg",
        frame,
        [
            cv2.IMWRITE_JPEG_QUALITY,
            quality
        ]
    )

    if not success:

        raise FrameExtractionError(
            "Unable to encode extracted frame"
        )

    # Supports Windows paths containing Unicode.

    path.write_bytes(
        encoded.tobytes()
    )


class FrameExtractor:

    def extract(
        self,

        video_path: Path,

        output_dir: Path,

        video_id: str,

        job_id: str,

        original_filename: str,

        duration_seconds: float,

        interval_seconds: float,

        progress_callback: Callable | None = None
    ) -> FrameManifest:

        if not video_path.is_file():

            raise FrameExtractionError(
                "Original video file not found"
            )

        if (
            not math.isfinite(interval_seconds)
            or interval_seconds <= 0
        ):

            raise FrameExtractionError(
                "Invalid extraction interval"
            )

        if (
            not math.isfinite(duration_seconds)
            or duration_seconds <= 0
        ):

            raise FrameExtractionError(
                "Invalid video duration"
            )

        output_dir.mkdir(
            parents=True,
            exist_ok=False
        )

        capture = cv2.VideoCapture(
            str(video_path)
        )

        try:

            if not capture.isOpened():

                raise FrameExtractionError(
                    "OpenCV could not open the video"
                )

            fps = float(
                capture.get(
                    cv2.CAP_PROP_FPS
                )
            )

            if (
                not math.isfinite(fps)
                or fps <= 0
            ):

                raise FrameExtractionError(
                    "Invalid video frame rate"
                )

            raw_count = capture.get(
                cv2.CAP_PROP_FRAME_COUNT
            )

            reported_total = (
                int(raw_count)
                if math.isfinite(raw_count)
                and raw_count > 0
                else None
            )

            expected_frames = max(
                1,
                math.ceil(
                    duration_seconds * fps
                )
            )

            frames = []

            decoded_frames = 0

            original_width = 0

            original_height = 0

            next_sample_time = 0.0

            previous_timestamp = -1.0

            last_progress = -1

            sampling_limit_reached = False

            started = time.monotonic()

            while True:

                if (
                    time.monotonic() - started
                    > settings.FRAME_PROCESSING_TIMEOUT_SECONDS
                ):

                    raise FrameExtractionError(
                        "Video processing timed out"
                    )

                success, frame = capture.read()

                if not success:
                    break

                if (
                    frame is None
                    or frame.size == 0
                ):

                    raise FrameExtractionError(
                        "Invalid decoded video frame"
                    )

                frame_number = decoded_frames

                decoded_frames += 1

                if (
                    decoded_frames
                    > settings.MAX_DECODED_FRAMES
                ):

                    raise FrameExtractionError(
                        "Maximum decoded frame limit exceeded"
                    )

                # Read decoder timestamp in milliseconds.

                raw_timestamp = (
                    capture.get(
                        cv2.CAP_PROP_POS_MSEC
                    ) / 1000.0
                )

                estimated_timestamp = (
                    frame_number / fps
                )

                if (
                    math.isfinite(raw_timestamp)
                    and raw_timestamp >= 0
                    and raw_timestamp > previous_timestamp
                ):

                    timestamp = raw_timestamp

                    timestamp_source = "opencv"

                else:

                    timestamp = max(
                        estimated_timestamp,
                        previous_timestamp + 1.0 / fps
                    )

                    timestamp_source = "estimated"

                previous_timestamp = timestamp

                # Generate a thumbnail from the first frame.

                if decoded_frames == 1:

                    original_height, original_width = (
                        frame.shape[:2]
                    )

                    thumbnail = resize_frame(
                        frame,

                        settings.THUMBNAIL_WIDTH,

                        settings.THUMBNAIL_WIDTH
                    )

                    save_jpeg(
                        thumbnail,

                        output_dir / "thumbnail.jpg",

                        settings.FRAME_JPEG_QUALITY
                    )

                # Sample frames according to their timestamps.

                if timestamp + 1e-6 >= next_sample_time:

                    if (
                        len(frames)
                        < settings.MAX_EXTRACTED_FRAMES
                    ):

                        processed_frame = resize_frame(
                            frame,

                            settings.FRAME_MAX_WIDTH,

                            settings.FRAME_MAX_HEIGHT
                        )

                        frame_id = len(frames) + 1

                        filename = (
                            f"frame_{frame_id:06d}.jpg"
                        )

                        save_jpeg(
                            processed_frame,

                            output_dir / filename,

                            settings.FRAME_JPEG_QUALITY
                        )

                        height, width = (
                            processed_frame.shape[:2]
                        )

                        frames.append(
                            FrameMetadata(
                                frame_id=frame_id,

                                frame_number=frame_number,

                                timestamp_seconds=round(
                                    timestamp,
                                    6
                                ),

                                timestamp_formatted=(
                                    format_timestamp(
                                        timestamp
                                    )
                                ),

                                timestamp_source=(
                                    timestamp_source
                                ),

                                filename=filename,

                                width=width,

                                height=height
                            )
                        )

                    else:

                        sampling_limit_reached = True

                    next_sample_time = (
                        math.floor(
                            (timestamp + 1e-6)
                            / interval_seconds
                        ) + 1
                    ) * interval_seconds

                # Reserve 100% for successful completion.

                progress = min(
                    99,
                    int(
                        decoded_frames
                        / expected_frames
                        * 100
                    )
                )

                if (
                    progress_callback
                    and progress > last_progress
                ):

                    progress_callback(
                        progress,
                        decoded_frames,
                        len(frames)
                    )

                    last_progress = progress

            if decoded_frames == 0 or not frames:

                raise FrameExtractionError(
                    "No video frames could be decoded"
                )

            manifest = FrameManifest(
                video_id=video_id,

                job_id=job_id,

                original_filename=original_filename,

                original_width=original_width,

                original_height=original_height,

                original_fps=fps,

                duration_seconds=duration_seconds,

                reported_total_frames=reported_total,

                decoded_frames=decoded_frames,

                extracted_frames=len(frames),

                interval_seconds=interval_seconds,

                thumbnail="thumbnail.jpg",

                sampling_limit_reached=(
                    sampling_limit_reached
                ),

                frames=frames
            )

            # Write the manifest atomically.

            temporary_manifest = (
                output_dir / "manifest.tmp"
            )

            temporary_manifest.write_text(
                manifest.model_dump_json(
                    indent=2
                ),

                encoding="utf-8"
            )

            temporary_manifest.replace(
                output_dir / "manifest.json"
            )

            return manifest

        finally:

            capture.release()


frame_extractor = FrameExtractor()