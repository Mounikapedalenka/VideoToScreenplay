import math

from pathlib import Path

from scenedetect import (
    ContentDetector,
    SceneManager
)

from scenedetect.backends.opencv import (
    VideoStreamCv2
)

from app.config.settings import settings

from app.schemas.scene_detection import (
    DetectedShot,
    SceneDetectionResult
)


class SceneDetectionError(Exception):

    pass


def build_shots(
    ranges,
    fps: float,
    decoded_frames: int
):

    if (
        not math.isfinite(fps)
        or fps <= 0
        or decoded_frames <= 0
    ):

        raise SceneDetectionError(
            "Video timing is invalid"
        )

    previous_end = 0

    shots = []

    for number, (start, end) in enumerate(
        ranges,
        1
    ):

        if (
            start != previous_end
            or end <= start
            or end > decoded_frames
        ):

            raise SceneDetectionError(
                "Detector returned inconsistent "
                "shot boundaries"
            )

        start_time = start / fps

        end_time = end / fps

        duration = (end - start) / fps

        shot = DetectedShot(

            scene_number=number,

            start_frame=start,

            end_frame=end,

            start_time=start_time,

            end_time=end_time,

            duration_seconds=duration
        )

        shots.append(shot)

        previous_end = end

    if (
        not shots
        or previous_end != decoded_frames
    ):

        raise SceneDetectionError(
            "Shot boundaries do not cover "
            "the decoded video"
        )

    return shots


class SceneDetectionService:

    def detect(
        self,

        path: Path,

        threshold: float,

        min_scene_seconds: float,

        expected_duration: float,

        expected_frames: int | None,

        expected_fps: float | None = None
    ):

        if not path.is_file():

            raise SceneDetectionError(
                "Original video file is missing"
            )

        video = VideoStreamCv2(
            str(path)
        )

        try:

            fps = float(
                video.frame_rate
            )

            if (
                not math.isfinite(fps)

                or fps <= 0

                or fps > settings.SCENE_MAX_FPS
            ):

                raise SceneDetectionError(
                    "Unsupported video frame rate"
                )

            max_frames = (
                settings.SCENE_MAX_DECODED_FRAMES
            )

            reported_duration = (
                video.duration
            )

            if (
                reported_duration is not None

                and reported_duration.get_frames()
                > max_frames
            ):

                raise SceneDetectionError(
                    "Video exceeds the scene "
                    "detection frame limit"
                )

            # Create a SceneManager instance.

            manager = SceneManager()

            # Convert minimum cut spacing from
            # seconds into video frames.

            min_scene_frames = max(
                1,
                math.ceil(
                    min_scene_seconds * fps
                )
            )

            # Configure the scene detector.

            detector = ContentDetector(

                threshold=threshold,

                min_scene_len=min_scene_frames
            )

            manager.add_detector(
                detector
            )

            # Detect scene transitions using the
            # original uploaded MP4 video.

            decoded = manager.detect_scenes(

                video=video,

                duration=max_frames + 1,

                show_progress=False
            )

            if decoded <= 0:

                raise SceneDetectionError(
                    "No video frames could be decoded"
                )

            if decoded > max_frames:

                raise SceneDetectionError(
                    "Video exceeds the scene "
                    "detection frame limit"
                )

            # Include one continuous shot if the
            # video contains no detected transitions.

            timecodes = manager.get_scene_list(
                start_in_scene=True
            )

            ranges = [

                (
                    start.get_frames(),

                    end.get_frames()
                )

                for start, end in timecodes
            ]

            shots = build_shots(

                ranges=ranges,

                fps=fps,

                decoded_frames=decoded
            )

            if (
                len(shots)
                > settings.SCENE_MAX_SHOTS
            ):

                raise SceneDetectionError(
                    "Too many detected shots; "
                    "raise the detection threshold"
                )

            warnings = []

            analyzed_duration = (
                decoded / fps
            )

            if (
                expected_frames

                and decoded != expected_frames
            ):

                warnings.append(
                    f"Decoded {decoded} frames; "
                    f"upload metadata reported "
                    f"{expected_frames}."
                )

            if (
                abs(
                    analyzed_duration
                    - expected_duration
                )
                > max(1.0, 2 / fps)
            ):

                warnings.append(
                    "Analyzed duration differs "
                    "from uploaded video metadata."
                )

            if (
                expected_fps

                and abs(
                    fps - expected_fps
                ) > 0.1
            ):

                warnings.append(
                    "Detector FPS differs from "
                    "uploaded metadata."
                )

            result = SceneDetectionResult(

                scene_count=len(shots),

                cut_count=len(shots) - 1,

                fps=fps,

                decoded_frames=decoded,

                analyzed_duration_seconds=(
                    analyzed_duration
                ),

                warnings=warnings
            )

            return result, shots

        finally:

            # Release OpenCV resources after
            # detection has completed.

            video.capture.release()


scene_detection_service = (
    SceneDetectionService()
)