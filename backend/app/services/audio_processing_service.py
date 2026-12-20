import tempfile
import time

from collections import Counter
from pathlib import Path
from threading import Event
from typing import Callable

import numpy as np

from app.config.settings import settings

from app.config.logging import logger

from app.schemas.audio_processing import (
    WordTimestamp,
    TranscriptSegment,
    SceneDialogueReference,
    SceneAudioObservation,
    AudioProcessingSummary,
    AudioProcessingResult
)

from app.services.audio_extraction_service import (
    audio_extraction_service,
    finite_float,
    SAMPLE_RATE
)

def probability_value(value):

    result = finite_float(value)

    if result is None:

        return None

    if 0 <= result <= 1:

        return result

    return None

def normalize_segments(
    raw_segments: list,
    audio_duration: float
):

    if (
        len(raw_segments)
        > settings.AUDIO_MAX_TRANSCRIPT_SEGMENTS
    ):

        raise RuntimeError(
            "Transcript segment limit exceeded"
        )

    normalized = []

    discarded_count = 0

    for raw in raw_segments:

        if not isinstance(raw, dict):

            discarded_count += 1

            continue

        text = raw.get(
            "text",
            ""
        )

        if not isinstance(text, str):

            discarded_count += 1

            continue

        text = text.strip()

        start = finite_float(
            raw.get("start")
        )

        end = finite_float(
            raw.get("end")
        )

        if (
            not text

            or len(text) > 2000

            or start is None

            or end is None
        ):

            discarded_count += 1

            continue

        logprob = finite_float(
            raw.get("avg_logprob")
        )

        no_speech = probability_value(
            raw.get("no_speech_prob")
        )

        # Conservative rejection of particularly
        # uncertain segments that look like silence.

        if (
            no_speech is not None

            and logprob is not None

            and no_speech >= 0.6

            and logprob < -1.0
        ):

            discarded_count += 1

            continue

        warnings = []

        clipped_start = round(
            max(
                0.0,

                min(
                    start,
                    audio_duration
                )
            ),

            6
        )

        clipped_end = round(
            max(
                0.0,

                min(
                    end,
                    audio_duration
                )
            ),

            6
        )

        if clipped_end <= clipped_start:

            discarded_count += 1

            continue

        if (
            abs(clipped_start - start) > 0.001

            or abs(clipped_end - end) > 0.001
        ):

            warnings.append(
                "Segment timestamps were clipped "
                "to the available audio timeline."
            )

        if (
            logprob is not None

            and logprob < -0.8
        ):

            warnings.append(
                "Low-confidence transcription; "
                "listen to the original audio."
            )

        if (
            no_speech is not None

            and no_speech >= 0.6
        ):

            warnings.append(
                "High no-speech probability."
            )

        words = []

        invalid_word_count = 0

        raw_words = raw.get(
            "words",
            []
        ) or []

        if len(raw_words) > 500:

            raise RuntimeError(
                "Word timestamp limit exceeded"
            )

        for raw_word in raw_words:

            if not isinstance(raw_word, dict):

                invalid_word_count += 1

                continue

            word_text = raw_word.get(
                "word",
                ""
            )

            if not isinstance(word_text, str):

                invalid_word_count += 1

                continue

            word_text = word_text.strip()

            word_start = finite_float(
                raw_word.get("start")
            )

            word_end = finite_float(
                raw_word.get("end")
            )

            if (
                not word_text

                or len(word_text) > 200

                or word_start is None

                or word_end is None
            ):

                invalid_word_count += 1

                continue

            word_start = round(
                max(
                    clipped_start,
                    word_start
                ),

                6
            )

            word_end = round(
                min(
                    clipped_end,
                    word_end
                ),

                6
            )

            if word_end <= word_start:

                invalid_word_count += 1

                continue

            words.append(
                WordTimestamp(
                    text=word_text,

                    start_time=word_start,

                    end_time=word_end,

                    probability=probability_value(
                        raw_word.get("probability")
                    )
                )
            )

        if invalid_word_count:

            warnings.append(
                f"{invalid_word_count} invalid "
                "word timestamps were omitted."
            )
            
            if not any(
                char.isalnum()
                for char in text
            ):
                discarded_count += 1

                continue
            word_probabilities = [

                word.probability

                for word in words

                if word.probability is not None
            ]
            average_word_confidence = (

                sum(word_probabilities)
                / len(word_probabilities)

                if word_probabilities

                else None
            )
            if (
                logprob is not None

                and logprob < -1.0

                and average_word_confidence is not None

                and average_word_confidence < 0.30
            ):

                discarded_count += 1

                logger.info(
                    "Discarded low-confidence audio segment"
                )

                continue
        normalized.append(
            {
                "start_time": clipped_start,

                "end_time": clipped_end,

                "text": text,

                "avg_logprob": logprob,

                "no_speech_probability": (
                    no_speech
                ),

                "words": words,

                "warnings": warnings
            }
        )

    normalized.sort(
        key=lambda segment: (
            segment["start_time"],
            segment["end_time"]
        )
    )

    segments = [

        TranscriptSegment(
            segment_id=f"D{index:04d}",

            **segment
        )

        for index, segment in enumerate(
            normalized,

            start=1
        )
    ]

    return segments, discarded_count

def align_transcript_to_scenes(
    scenes: list[dict],
    segments: list[TranscriptSegment]
):

    items = []

    for scene in scenes:

        references = []

        for segment in segments:

            overlap_start = max(
                scene["start_time"],

                segment.start_time
            )

            overlap_end = min(
                scene["end_time"],

                segment.end_time
            )

            if overlap_end <= overlap_start:

                continue

            references.append(
                SceneDialogueReference(
                    segment_id=segment.segment_id,

                    overlap_start=overlap_start,

                    overlap_end=overlap_end
                )
            )

        items.append(
            SceneAudioObservation(
                scene_number=scene["scene_number"],

                start_time=scene["start_time"],

                end_time=scene["end_time"],

                segment_refs=references
            )
        )

    return items

class AudioProcessingService:

    def transcribe_audio(
        self,
        samples: np.ndarray,
        language: str,
        progress_callback: Callable,
        check_limits: Callable
    ):

        import torch
        import whisper

        if settings.WHISPER_DEVICE == "cuda":

            if not torch.cuda.is_available():

                raise RuntimeError(
                    "CUDA requested but unavailable"
                )

        device = settings.WHISPER_DEVICE

        model = None

        progress_callback(
            35,

            "loading_model",

            "Loading pretrained Whisper model"
        )

        try:

            model = whisper.load_model(
                settings.WHISPER_MODEL_NAME,

                device=device
            )

            check_limits()

            progress_callback(
                50,

                "transcribing",

                "Transcribing original audio"
            )

            with torch.inference_mode():

                result = model.transcribe(
                    samples,

                    task="transcribe",

                    language=(
                        None

                        if language == "auto"

                        else language
                    ),

                    fp16=(device == "cuda"),

                    temperature=0.0,

                    condition_on_previous_text=False,

                    word_timestamps=True,

                    no_speech_threshold=0.6,

                    logprob_threshold=-1.0,

                    verbose=None
                )

            check_limits()

            return result

        finally:

            model = None

            if device == "cuda":

                torch.cuda.empty_cache()

    def build_result(
        self,
        video_id: str,
        context: dict,
        requested_language: str,
        audio_status: str,
        stream_present: bool,
        audio_duration: float,
        alignment_source: str | None,
        language: str | None,
        segments: list[TranscriptSegment],
        discarded_count: int,
        warnings: list[str]
    ):

        scenes = context[
            "scenes"
        ]

        items = align_transcript_to_scenes(
            scenes,
            segments
        )

        reference_counts = Counter(

            reference.segment_id

            for scene in items

            for reference in scene.segment_refs
        )

        summary = AudioProcessingSummary(
            scene_count=len(scenes),

            segment_count=len(segments),

            word_count=sum(
                len(segment.words)
                for segment in segments
            ),

            scenes_with_dialogue=sum(
                bool(scene.segment_refs)
                for scene in items
            ),

            cross_scene_segment_count=sum(
                count > 1
                for count in reference_counts.values()
            ),

            discarded_segment_count=discarded_count
        )

        if language is None:

            language_source = "unavailable"

        elif requested_language == "auto":

            language_source = "auto"

        else:

            language_source = "requested"

        return AudioProcessingResult(
            video_id=video_id,

            scene_run_id=context["scene_run_id"],

            model_name=settings.WHISPER_MODEL_NAME,

            requested_language=requested_language,

            language=language,

            language_source=language_source,

            audio_status=audio_status,

            audio_stream_present=stream_present,

            audio_duration_seconds=round(
                audio_duration,
                6
            ),

            video_duration_seconds=scenes[-1][
                "end_time"
            ],

            audio_alignment_source=alignment_source,

            summary=summary,

            segments=segments,

            items=items,

            warnings=warnings
        )

    def process_video(
        self,
        video_id: str,
        video_path: Path,
        context: dict,
        language: str,
        progress_callback: Callable,
        stop_event: Event
    ):

        started_at = time.monotonic()

        def check_limits():

            if stop_event.is_set():

                raise RuntimeError(
                    "Audio processing cancelled"
                )

            if (
                time.monotonic() - started_at

                > settings.AUDIO_PROCESSING_TIMEOUT_SECONDS
            ):

                raise TimeoutError(
                    "Audio processing exceeded time limit"
                )

        if not video_path.is_file():

            raise FileNotFoundError(
                "Original video file is missing"
            )

        scenes = context["scenes"]

        duration = float(
            scenes[-1]["end_time"]
        )

        warnings = [
            "Transcription is AI-generated "
            "and requires listening review.",

            "Speaker identities are unknown.",

            "Scene associations are based "
            "on timestamp overlap."
        ]

        progress_callback(
            10,

            "inspecting_audio",

            "Checking video audio stream"
        )

        stream_info = (
            audio_extraction_service.probe_audio(
                video_path
            )
        )

        check_limits()

        if not stream_info["has_audio"]:

            warnings.append(
                "The video does not contain an audio stream."
            )

            return self.build_result(
                video_id=video_id,

                context=context,

                requested_language=language,

                audio_status="no_audio",

                stream_present=False,

                audio_duration=0.0,

                alignment_source=None,

                language=None,

                segments=[],

                discarded_count=0,

                warnings=warnings
            )

        alignment_source = stream_info[
            "alignment_source"
        ]

        if alignment_source != "video_stream_start_time":

            warnings.append(
                "Audio synchronization uses "
                "a fallback stream start timestamp."
            )

        progress_callback(
            20,

            "extracting_audio",

            "Extracting 16 kHz mono audio"
        )

        with tempfile.TemporaryDirectory(
            prefix="scriptvision_audio_"
        ) as temp_directory:

            wav_path = (
                Path(temp_directory)
                / "audio.wav"
            )

            audio_extraction_service.extract_audio(
                video_path=video_path,

                output_path=wav_path,

                stream_info=stream_info,

                duration_seconds=duration
            )

            check_limits()

            samples = (
                audio_extraction_service.load_audio_samples(
                    wav_path,

                    duration
                )
            )

            audio_duration = (
                len(samples) / SAMPLE_RATE
            )

            progress_callback(
                30,

                "audio_extracted",

                "Audio extraction completed"
            )

            # Skip Whisper for empty or digitally
            # silent audio to reduce hallucinations.

            is_silent = (
                samples.size == 0

                or float(
                    np.max(
                        np.abs(samples)
                    )
                ) <= 1 / 32768
            )

            if is_silent:

                warnings.append(
                    "No non-silent audio samples "
                    "were available for transcription."
                )

                return self.build_result(
                    video_id=video_id,

                    context=context,

                    requested_language=language,

                    audio_status="no_speech_detected",

                    stream_present=True,

                    audio_duration=audio_duration,

                    alignment_source=alignment_source,

                    language=None,

                    segments=[],

                    discarded_count=0,

                    warnings=warnings
                )

            raw_result = self.transcribe_audio(
                samples=samples,

                language=language,

                progress_callback=progress_callback,

                check_limits=check_limits
            )

        # The temporary WAV has now been deleted.

        progress_callback(
            85,

            "aligning_dialogue",

            "Matching transcript timestamps to scenes"
        )

        segments, discarded_count = normalize_segments(
            raw_result.get("segments", []),

            min(
                audio_duration,
                duration
            )
        )

        detected_language = raw_result.get(
            "language"
        )

        if language != "auto" and segments:

            detected_language = language

        if not segments:

            detected_language = None

            warnings.append(
                "No speech segments were retained. "
                "This does not prove that "
                "the video contained no speech."
            )

        if discarded_count:

            warnings.append(
                f"{discarded_count} invalid or "
                "uncertain transcript segments were omitted."
            )

        check_limits()

        return self.build_result(
            video_id=video_id,

            context=context,

            requested_language=language,

            audio_status=(
                "transcribed"

                if segments

                else "no_speech_detected"
            ),

            stream_present=True,

            audio_duration=audio_duration,

            alignment_source=alignment_source,

            language=detected_language,

            segments=segments,

            discarded_count=discarded_count,

            warnings=warnings
        )

audio_processing_service = (
    AudioProcessingService()
)