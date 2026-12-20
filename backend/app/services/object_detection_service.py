import math
import time

from collections import Counter
from pathlib import Path
from threading import Event
from typing import Callable

import cv2

from app.config.settings import settings

from app.config.logging import logger

from app.schemas.object_detection import (
    DetectedObject,
    DetectedCharacter,
    SceneObjectObservation,
    ObjectDetectionSummary,
    ObjectDetectionResult
)


class SceneAccumulator:

    def __init__(
        self,
        scene: dict,
        fps: float
    ):

        self.scene = scene

        self.fps = fps

        self.analyzed_frames = 0

        self.peak_people = 0

        self.objects = {}

        self.characters = {}

        self.warnings = set()

    def add_frame(
        self,
        result,
        frame_index: int
    ):

        self.analyzed_frames += 1

        timestamp = round(
            frame_index / self.fps,
            6
        )

        boxes = result.boxes

        if boxes is None or len(boxes) == 0:
            return

        class_ids = (
            boxes.cls.cpu().tolist()
        )

        confidences = (
            boxes.conf.cpu().tolist()
        )

        if boxes.id is not None:

            track_ids = (
                boxes.id.cpu().tolist()
            )

        else:

            track_ids = [
                None
            ] * len(class_ids)

        object_counts = Counter()

        frame_confidences = {}

        person_count = 0

        seen_tracks = set()

        for class_id, confidence, track_id in zip(
            class_ids,
            confidences,
            track_ids
        ):

            confidence = float(confidence)

            if not math.isfinite(confidence):
                continue

            confidence = min(
                1.0,
                max(0.0, confidence)
            )

            label = result.names[
                int(class_id)
            ]

            if label == "person":

                person_count += 1

                if track_id is None:

                    self.warnings.add(
                        "Some person detections "
                        "did not receive a track ID."
                    )

                    continue

                if (
                    not math.isfinite(track_id)
                    or track_id < 0
                ):

                    continue

                track_id = int(track_id)

                self.add_character(
                    track_id=track_id,
                    confidence=confidence,
                    timestamp=timestamp,
                    count_frame=(
                        track_id not in seen_tracks
                    )
                )

                seen_tracks.add(track_id)

            else:

                object_counts[label] += 1

                previous_confidence = (
                    frame_confidences.get(
                        label,
                        0.0
                    )
                )

                frame_confidences[label] = max(
                    previous_confidence,
                    confidence
                )

        self.peak_people = max(
            self.peak_people,
            person_count
        )

        for label, count in object_counts.items():

            self.add_object(
                label=label,
                confidence=frame_confidences[label],
                count=count,
                timestamp=timestamp
            )

    def add_character(
        self,
        track_id: int,
        confidence: float,
        timestamp: float,
        count_frame: bool
    ):

        character = self.characters.get(
            track_id
        )

        if character is None:

            if (
                len(self.characters)
                >= settings.OBJECT_MAX_TRACKS_PER_SCENE
            ):

                self.warnings.add(
                    "Character track limit reached."
                )

                return

            scene_number = self.scene[
                "scene_number"
            ]

            character_id = (
                f"S{scene_number:03d}"
                f"-P{track_id:03d}"
            )

            character = {
                "character_id": character_id,
                "track_id": track_id,
                "label": "person",
                "confidence": confidence,
                "frames_seen": 0,
                "first_seen": timestamp,
                "last_seen": timestamp
            }

            self.characters[
                track_id
            ] = character

        character["confidence"] = max(
            character["confidence"],
            confidence
        )

        character["last_seen"] = timestamp

        if count_frame:

            character["frames_seen"] += 1

    def add_object(
        self,
        label: str,
        confidence: float,
        count: int,
        timestamp: float
    ):

        observation = self.objects.get(
            label
        )

        if observation is None:

            observation = {
                "label": label,
                "confidence": confidence,
                "peak_count": count,
                "frames_seen": 0,
                "first_seen": timestamp,
                "last_seen": timestamp
            }

            self.objects[
                label
            ] = observation

        observation["confidence"] = max(
            observation["confidence"],
            confidence
        )

        observation["peak_count"] = max(
            observation["peak_count"],
            count
        )

        observation["frames_seen"] += 1

        observation["last_seen"] = timestamp

    def build_result(self):

        characters = [

            DetectedCharacter(
                **{
                    **character,
                    "confidence": round(
                        character["confidence"],
                        4
                    )
                }
            )

            for character in sorted(
                self.characters.values(),
                key=lambda item: item["track_id"]
            )
        ]

        objects = [

            DetectedObject(
                **{
                    **observation,
                    "confidence": round(
                        observation["confidence"],
                        4
                    )
                }
            )

            for observation in sorted(
                self.objects.values(),
                key=lambda item: item["label"]
            )
        ]

        return SceneObjectObservation(
            scene_number=self.scene[
                "scene_number"
            ],

            start_time=self.scene[
                "start_time"
            ],

            end_time=self.scene[
                "end_time"
            ],

            analyzed_frames=self.analyzed_frames,

            peak_people=self.peak_people,

            characters=characters,

            objects=objects,

            warnings=sorted(
                self.warnings
            )
        )


class ObjectDetectionService:

    def validate_scenes(
        self,
        scenes: list[dict],
        expected_frames: int,
        fps: float
    ):

        if (
            not math.isfinite(fps)
            or fps <= 0
        ):

            raise ValueError(
                "Invalid scene FPS"
            )

        if not scenes:

            raise ValueError(
                "No Stage 6 scenes available"
            )

        if len(scenes) > 300:

            raise ValueError(
                "Scene limit exceeded"
            )

        if (
            expected_frames <= 0

            or expected_frames
            > settings.OBJECT_MAX_DECODED_FRAMES
        ):

            raise ValueError(
                "Video frame limit exceeded"
            )

        expected_start = 0

        for index, scene in enumerate(
            scenes,
            start=1
        ):

            if scene["scene_number"] != index:

                raise ValueError(
                    "Invalid scene numbering"
                )

            start_frame = scene[
                "start_frame"
            ]

            end_frame = scene[
                "end_frame"
            ]

            if start_frame != expected_start:

                raise ValueError(
                    "Scene boundaries are not continuous"
                )

            if end_frame <= start_frame:

                raise ValueError(
                    "Invalid scene frame range"
                )

            if not math.isclose(
                scene["start_time"],
                start_frame / fps,
                abs_tol=0.002
            ):

                raise ValueError(
                    "Invalid scene start timestamp"
                )

            if not math.isclose(
                scene["end_time"],
                end_frame / fps,
                abs_tol=0.002
            ):

                raise ValueError(
                    "Invalid scene end timestamp"
                )

            expected_start = end_frame

        if expected_start != expected_frames:

            raise ValueError(
                "Scene frame coverage mismatch"
            )

    def analyze_video(
        self,
        video_id: str,
        scene_run_id: str,
        video_path: Path,
        scenes: list[dict],
        expected_frames: int,
        fps: float,
        confidence: float,
        progress_callback: Callable[[int], None],
        stop_event: Event
    ):

        start_clock = time.monotonic()

        from ultralytics import YOLO

        self.validate_scenes(
            scenes,
            expected_frames,
            fps
        )

        if not video_path.is_file():
            raise FileNotFoundError(
                "Uploaded video file is missing"
            )

        capture = cv2.VideoCapture(str(video_path))

        if not capture.isOpened():
            capture.release()
            raise RuntimeError(
                "Unable to open video"
            )

        model = None

        scene_results = []

        decoded_frames = 0
        analyzed_frames = 0

        last_progress = 10

        # Calculate the sampling interval.
        target_fps = settings.OBJECT_TARGET_FPS

        frame_step = max(
            1,
            math.ceil(fps / target_fps)
        )

        effective_fps = fps / frame_step

        expected_analyzed_frames = sum(
            (
                scene["end_frame"]
                - scene["start_frame"]
                + frame_step - 1
            ) // frame_step
            for scene in scenes
        )

        logger.info(
            "Optimized YOLO started | "
            "video=%s | source_fps=%.2f | "
            "sampling_fps=%.2f | "
            "frame_step=%s | total_frames=%s | "
            "expected_sampled_frames=%s | "
            "device=%s | image_size=%s | timeout=%ss",
            video_id,
            fps,
            effective_fps,
            frame_step,
            expected_frames,
            expected_analyzed_frames,
            settings.OBJECT_DEVICE,
            settings.OBJECT_IMAGE_SIZE,
            settings.OBJECT_PROCESSING_TIMEOUT_SECONDS
        )

        def check_processing_limits():

            if stop_event.is_set():
                raise RuntimeError(
                    "Object detection cancelled"
                )

            elapsed = time.monotonic() - start_clock

            if (
                elapsed
                > settings.OBJECT_PROCESSING_TIMEOUT_SECONDS
            ):
                raise TimeoutError(
                    f"YOLO processing exceeded "
                    f"{settings.OBJECT_PROCESSING_TIMEOUT_SECONDS} "
                    f"seconds. "
                    f"Decoded frames: {decoded_frames}/"
                    f"{expected_frames}. "
                    f"Analyzed frames: {analyzed_frames}/"
                    f"{expected_analyzed_frames}."
                )

        try:

            for scene in scenes:

                check_processing_limits()

                scene_number = scene["scene_number"]
                start_frame = scene["start_frame"]
                end_frame = scene["end_frame"]

                scene_start_clock = time.monotonic()

                logger.info(
                    "Analyzing scene %s | "
                    "frames=%s-%s",
                    scene_number,
                    start_frame,
                    end_frame
                )

                # Independent model/tracker for each scene.
                # Preserves Stage 7 character ID behavior.

                model = YOLO(
                    settings.OBJECT_MODEL_NAME
                )

                check_processing_limits()

                accumulator = SceneAccumulator(
                    scene=scene,
                    fps=fps
                )

                if frame_step > 1:
                    accumulator.warnings.add(
                        "Frame sampling may miss brief "
                        "objects and reduce tracking continuity."
                    )

                for frame_index in range(
                    start_frame,
                    end_frame
                ):

                    check_processing_limits()

                    success, frame = capture.read()

                    if not success:
                        raise RuntimeError(
                            "Video ended before expected "
                            "frame count"
                        )

                    decoded_frames += 1

                    # Analyze the first frame of every
                    # scene and subsequent sampled frames.

                    should_analyze = (
                        (frame_index - start_frame)
                        % frame_step == 0
                    )

                    if should_analyze:

                        results = model.track(
                            source=frame,

                            persist=True,

                            tracker="bytetrack.yaml",

                            conf=confidence,

                            iou=(
                                settings.OBJECT_IOU_THRESHOLD
                            ),

                            imgsz=settings.OBJECT_IMAGE_SIZE,

                            device=settings.OBJECT_DEVICE,

                            max_det=(
                                settings
                                .OBJECT_MAX_DETECTIONS_PER_FRAME
                            ),

                            verbose=False,

                            save=False,

                            show=False
                        )

                        check_processing_limits()

                        if len(results) != 1:
                            raise RuntimeError(
                                "Unexpected YOLO results"
                            )

                        accumulator.add_frame(
                            result=results[0],

                            # Original video frame index.
                            # Required for accurate timestamps.
                            frame_index=frame_index
                        )

                        analyzed_frames += 1

                        del results

                    # Progress is based on original frames
                    # read, not only sampled frames.

                    progress = 10 + int(
                        decoded_frames
                        / expected_frames
                        * 80
                    )

                    if progress >= last_progress + 5:

                        progress_callback(
                            min(90, progress)
                        )

                        last_progress = progress

                    # Additional diagnostics in the log.

                    if (
                        should_analyze
                        and analyzed_frames % 25 == 0
                    ):

                        logger.info(
                            "YOLO progress | "
                            "decoded=%s/%s | "
                            "analyzed=%s/%s | "
                            "elapsed=%.2fs",
                            decoded_frames,
                            expected_frames,
                            analyzed_frames,
                            expected_analyzed_frames,
                            time.monotonic() - start_clock
                        )

                scene_results.append(
                    accumulator.build_result()
                )

                logger.info(
                    "Scene completed | "
                    "scene=%s | sampled_frames=%s | "
                    "characters=%s | objects=%s | "
                    "elapsed=%.2fs",
                    scene_number,
                    accumulator.analyzed_frames,
                    len(accumulator.characters),
                    len(accumulator.objects),
                    time.monotonic() - scene_start_clock
                )

                model = None

            # Verify original video coverage.

            if decoded_frames != expected_frames:

                raise RuntimeError(
                    "Decoded frame count mismatch"
                )

            # Verify sampled frame coverage.

            if (
                analyzed_frames
                != expected_analyzed_frames
            ):

                raise RuntimeError(
                    "Sampled frame count mismatch"
                )

            if capture.grab():

                raise RuntimeError(
                    "Video contains frames not covered "
                    "by Stage 6"
                )

            check_processing_limits()

            unique_object_labels = sorted({
                observation.label

                for scene in scene_results

                for observation in scene.objects
            })

            total_character_tracks = sum(
                len(scene.characters)
                for scene in scene_results
            )

            summary = ObjectDetectionSummary(

                scene_count=len(scene_results),

                analyzed_frames=analyzed_frames,

                total_character_tracks=(
                    total_character_tracks
                ),

                unique_object_labels=(
                    unique_object_labels
                )
            )

            warnings = [
                "Character IDs are local to each scene.",
                "Tracking IDs are not real identities.",
                "Detection outputs may contain errors.",
                "Confidence is the highest observed score.",
                "Timestamps use the Stage 6 FPS timebase."
            ]

            if frame_step > 1:

                warnings.append(
                    f"Analyzed {analyzed_frames} of "
                    f"{decoded_frames} source frames."
                )

                warnings.append(
                    f"Nominal sampling rate: "
                    f"{effective_fps:.2f} FPS. "
                    "Brief objects may be missed."
                )

            logger.info(
                "Optimized YOLO completed | "
                "video=%s | scenes=%s | "
                "decoded=%s | analyzed=%s | "
                "characters=%s | elapsed=%.2fs",
                video_id,
                len(scene_results),
                decoded_frames,
                analyzed_frames,
                total_character_tracks,
                time.monotonic() - start_clock
            )

            return ObjectDetectionResult(

                video_id=video_id,

                scene_run_id=scene_run_id,

                model_name=settings.OBJECT_MODEL_NAME,

                tracker="ByteTrack",

                tracking_scope="scene",

                confidence_threshold=confidence,

                fps=fps,

                summary=summary,

                items=scene_results,

                warnings=warnings
            )

        finally:

            capture.release()

            model = None


object_detection_service = (
    ObjectDetectionService()
)