import asyncio
import json
import math
import subprocess

from fractions import Fraction
from pathlib import Path

from fastapi import HTTPException
from pydantic import ValidationError

from app.config.settings import settings
from app.schemas.media import MediaMetadata


def parse_positive_float(value):
    try:
        result = float(value)

        if math.isfinite(result) and result > 0:
            return result

    except (ValueError, TypeError, OverflowError):
        pass

    return None


def parse_optional_int(value):
    try:
        result = int(value)

        return result if result >= 0 else None

    except (ValueError, TypeError, OverflowError):
        return None


def parse_fps(value):
    try:
        result = float(Fraction(str(value)))

        if math.isfinite(result) and result > 0:
            return result

    except (
        ValueError,
        TypeError,
        ZeroDivisionError,
        OverflowError,
    ):
        pass

    return None


class MediaService:

    async def probe_video(self, path: Path):

        command = [
            settings.FFPROBE_PATH,
            "-v",
            "error",
            "-protocol_whitelist",
            "file",
            "-show_format",
            "-show_streams",
            "-of",
            "json",
            str(path.resolve()),
        ]

        try:
            result = await asyncio.to_thread(
                subprocess.run,
                command,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                stdin=subprocess.DEVNULL,
                timeout=settings.FFPROBE_TIMEOUT_SECONDS,
                check=False,
            )

        except FileNotFoundError:
            raise HTTPException(
                status_code=503,
                detail=(
                    "FFprobe is not installed "
                    "or configured correctly"
                ),
            ) from None

        except subprocess.TimeoutExpired:
            raise HTTPException(
                status_code=422,
                detail="Video inspection timed out",
            ) from None

        except OSError:
            raise HTTPException(
                status_code=503,
                detail="Media inspection is unavailable",
            ) from None

        if result.returncode != 0:
            raise HTTPException(
                status_code=422,
                detail=(
                    "Video is corrupted or "
                    "cannot be inspected"
                ),
            )

        try:
            payload = json.loads(
                result.stdout.decode("utf-8")
            )

        except (
            json.JSONDecodeError,
            UnicodeDecodeError,
        ):
            raise HTTPException(
                status_code=422,
                detail="Invalid video metadata",
            ) from None

        if not isinstance(payload, dict):
            raise HTTPException(
                status_code=422,
                detail="Invalid video metadata structure",
            )

        return self.parse_metadata(payload)

    def parse_metadata(self, payload: dict):

        streams = payload.get("streams", [])
        format_data = payload.get("format", {})

        if (
            not isinstance(streams, list)
            or not isinstance(format_data, dict)
            or not all(isinstance(s, dict) for s in streams)
        ):
            raise HTTPException(
                status_code=422,
                detail="Invalid video metadata structure",
            )

        video_stream = next(
            (
                stream
                for stream in streams
                if stream.get("codec_type") == "video"
                and not (
                    stream.get("disposition") or {}
                ).get("attached_pic", 0)
            ),
            None,
        )

        audio_stream = next(
            (
                stream
                for stream in streams
                if stream.get("codec_type") == "audio"
            ),
            None,
        )

        if video_stream is None:
            raise HTTPException(
                status_code=422,
                detail="No valid video stream found",
            )

        format_name = format_data.get("format_name", "")

        if (
            not isinstance(format_name, str)
            or "mp4" not in format_name.split(",")
        ):
            raise HTTPException(
                status_code=415,
                detail="Unsupported video container",
            )

        durations = [
            parse_positive_float(
                format_data.get("duration")
            ),
            *[
                parse_positive_float(
                    stream.get("duration")
                )
                for stream in streams
            ],
        ]

        duration = max(
            (
                value
                for value in durations
                if value is not None
            ),
            default=None,
        )

        if duration is None:
            raise HTTPException(
                status_code=422,
                detail="Unable to determine video duration",
            )

        if duration > settings.MAX_VIDEO_DURATION_SECONDS:
            raise HTTPException(
                status_code=422,
                detail=(
                    "Video duration must not exceed "
                    f"{settings.MAX_VIDEO_DURATION_SECONDS} "
                    "seconds"
                ),
            )

        width = parse_optional_int(
            video_stream.get("width")
        )

        height = parse_optional_int(
            video_stream.get("height")
        )

        if not width or not height:
            raise HTTPException(
                status_code=422,
                detail="Invalid video resolution",
            )

        # Support landscape and portrait videos

        landscape_valid = (
            width <= settings.MAX_VIDEO_WIDTH
            and height <= settings.MAX_VIDEO_HEIGHT
        )

        portrait_valid = (
            width <= settings.MAX_VIDEO_HEIGHT
            and height <= settings.MAX_VIDEO_WIDTH
        )

        if not (landscape_valid or portrait_valid):
            raise HTTPException(
                status_code=422,
                detail=(
                    "Video resolution exceeds "
                    "the configured limit"
                ),
            )

        fps = (
            parse_fps(
                video_stream.get("avg_frame_rate")
            )
            or parse_fps(
                video_stream.get("r_frame_rate")
            )
        )

        if fps is None:
            raise HTTPException(
                status_code=422,
                detail="Unable to determine video FPS",
            )

        try:
            return MediaMetadata(
                duration_seconds=duration,
                width=width,
                height=height,
                fps=fps,
                total_frames=parse_optional_int(
                    video_stream.get("nb_frames")
                ),
                video_codec=(
                    video_stream.get("codec_name")
                    or "unknown"
                ),
                audio_codec=(
                    audio_stream.get("codec_name")
                    if audio_stream
                    else None
                ),
                has_audio=audio_stream is not None,
                format_name=format_name,
                bitrate=parse_optional_int(
                    format_data.get("bit_rate")
                ),
            )

        except ValidationError:
            raise HTTPException(
                status_code=422,
                detail="Invalid extracted video metadata",
            ) from None


media_service = MediaService()