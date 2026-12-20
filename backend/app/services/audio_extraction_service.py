import json
import math
import subprocess
import wave

from pathlib import Path

import numpy as np

from app.config.settings import settings

from app.config.logging import logger

SAMPLE_RATE = 16000

def finite_float(value):

    try:

        result = float(value)

        if math.isfinite(result):

            return result

    except (
        ValueError,
        TypeError
    ):

        pass

    return None

class AudioExtractionService:

    def run_command(
        self,
        command: list[str],
        timeout: int
    ):

        try:

            result = subprocess.run(
                command,

                stdin=subprocess.DEVNULL,

                stdout=subprocess.PIPE,

                stderr=subprocess.PIPE,

                timeout=timeout,

                check=False
            )

        except FileNotFoundError as exc:

            raise RuntimeError(
                "FFmpeg or FFprobe executable "
                "is not configured correctly"
            ) from exc

        except subprocess.TimeoutExpired as exc:

            raise TimeoutError(
                "Audio extraction command timed out"
            ) from exc

        if result.returncode != 0:

            error_output = result.stderr.decode(
                "utf-8",
                errors="replace"
            )

            logger.error(
                "Media command failed | %s",
                error_output[-2000:]
            )

            raise RuntimeError(
                "Audio inspection or extraction failed"
            )

        return result.stdout

    def probe_audio(
        self,
        video_path: Path
    ):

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

            str(video_path.resolve())
        ]

        output = self.run_command(
            command,

            settings.FFPROBE_TIMEOUT_SECONDS
        )

        metadata = json.loads(
            output.decode("utf-8")
        )

        streams = metadata.get(
            "streams",
            []
        )

        video_stream = next(
            (
                stream

                for stream in streams

                if stream.get("codec_type") == "video"

                and not stream.get(
                    "disposition",
                    {}
                ).get("attached_pic", 0)
            ),

            None
        )

        audio_stream = next(
            (
                stream

                for stream in streams

                if stream.get("codec_type") == "audio"
            ),

            None
        )

        if video_stream is None:

            raise RuntimeError(
                "No valid video stream found"
            )

        if audio_stream is None:

            return {
                "has_audio": False,
                "audio_stream_index": None,
                "video_start_time": None,
                "alignment_source": None
            }

        video_start = finite_float(
            video_stream.get("start_time")
        )

        alignment_source = (
            "video_stream_start_time"
        )

        if video_start is None:

            video_start = finite_float(
                metadata.get(
                    "format",
                    {}
                ).get("start_time")
            )

            alignment_source = (
                "format_start_time_fallback"
            )

        if video_start is None:

            video_start = 0.0

            alignment_source = (
                "zero_fallback"
            )

        return {
            "has_audio": True,

            "audio_stream_index": int(
                audio_stream["index"]
            ),

            "video_start_time": video_start,

            "alignment_source": alignment_source
        }

    def extract_audio(
        self,
        video_path: Path,
        output_path: Path,
        stream_info: dict,
        duration_seconds: float
    ):

        if not stream_info["has_audio"]:

            raise ValueError(
                "Video contains no audio stream"
            )

        if (
            not math.isfinite(duration_seconds)

            or duration_seconds <= 0

            or duration_seconds
            > settings.MAX_VIDEO_DURATION_SECONDS + 2
        ):

            raise ValueError(
                "Invalid audio extraction duration"
            )

        video_start_time = stream_info[
            "video_start_time"
        ]

        stream_index = stream_info[
            "audio_stream_index"
        ]

        # Shift audio timestamps relative to the
        # video stream start, then pad or trim
        # the beginning when necessary.

        audio_filter = (
            f"asetpts=PTS-({video_start_time:.9f})/TB,"
            "aresample=16000:async=1:first_pts=0"
        )

        command = [
            settings.FFMPEG_PATH,

            "-nostdin",

            "-hide_banner",

            "-v",
            "error",

            "-y",

            "-copyts",

            "-protocol_whitelist",
            "file",

            "-i",
            str(video_path.resolve()),

            "-map",
            f"0:{stream_index}",

            "-vn",

            "-sn",

            "-dn",

            "-af",
            audio_filter,

            "-ac",
            "1",

            "-ar",
            str(SAMPLE_RATE),

            "-c:a",
            "pcm_s16le",

            "-t",
            f"{duration_seconds:.6f}",

            "-f",
            "wav",

            str(output_path.resolve())
        ]

        self.run_command(
            command,

            settings.AUDIO_FFMPEG_TIMEOUT_SECONDS
        )

        if not output_path.is_file():

            raise RuntimeError(
                "FFmpeg did not produce an audio file"
            )

        return output_path

    def load_audio_samples(
        self,
        wav_path: Path,
        duration_seconds: float
    ):

        max_samples = int(
            math.ceil(
                duration_seconds * SAMPLE_RATE
            )
        )

        with wave.open(
            str(wav_path),
            "rb"
        ) as wav_file:

            if (
                wav_file.getnchannels() != 1

                or wav_file.getframerate() != SAMPLE_RATE

                or wav_file.getsampwidth() != 2

                or wav_file.getcomptype() != "NONE"
            ):

                raise RuntimeError(
                    "Unexpected extracted audio format"
                )

            frame_count = wav_file.getnframes()

            if frame_count > max_samples + 1600:

                raise RuntimeError(
                    "Extracted audio exceeds allowed duration"
                )

            raw_audio = wav_file.readframes(
                frame_count
            )

        samples = np.frombuffer(
            raw_audio,

            dtype="<i2"
        ).astype(
            np.float32
        ) / 32768.0

        samples = samples[
            :max_samples
        ]

        return samples

audio_extraction_service = (
    AudioExtractionService()
)