import json
import math

MAX_RESULT_BYTES = 1024 * 1024
MAX_FRAMES = 120
MAX_SCENES = 120
MAX_SEGMENTS = 500


def _reject_constant(value):

    raise ValueError(
        "Non-finite JSON numbers are not allowed"
    )


def _unique_pairs(pairs):

    result = {}

    for key, value in pairs:

        if key in result:
            raise ValueError("Duplicate JSON key")

        result[key] = value

    return result


def decode_browser_result(raw):

    if not raw or len(raw) > MAX_RESULT_BYTES:

        raise ValueError(
            "Browser result must be between 1 byte and 1 MiB"
        )

    try:

        data = json.loads(
            raw.decode("utf-8"),
            parse_constant=_reject_constant,
            object_pairs_hook=_unique_pairs,
        )

    except (
        UnicodeError,
        RecursionError,
        ValueError
    ) as exc:

        raise ValueError(
            "Invalid browser result JSON"
        ) from exc

    stack = [(data, 0)]

    nodes = 0

    while stack:

        value, depth = stack.pop()

        nodes += 1

        if depth > 20 or nodes > 30000:

            raise ValueError(
                "Browser result is too complex"
            )

        if isinstance(value, dict):

            for key, child in value.items():

                if (
                    not key
                    or len(key) > 150
                    or key.startswith("$")
                    or "." in key
                    or "\x00" in key
                    or key in {
                        "__proto__",
                        "constructor",
                        "prototype"
                    }
                ):

                    raise ValueError(
                        "Invalid result field name"
                    )

                stack.append(
                    (child, depth + 1)
                )

        elif isinstance(value, list):

            if len(value) > 1000:

                raise ValueError(
                    "Result array is too large"
                )

            stack.extend(
                (child, depth + 1)
                for child in value
            )

        elif isinstance(value, str):

            if len(value) > 120000:

                raise ValueError(
                    "Result text is too long"
                )

        elif isinstance(value, float):

            if not math.isfinite(value):

                raise ValueError(
                    "Invalid number"
                )

        elif type(value) is int:

            if not -(2**63) <= value < 2**63:

                raise ValueError(
                    "Integer is outside the supported range"
                )

    if not isinstance(data, dict):

        raise ValueError(
            "Expected a JSON object"
        )

    return data


def _require(condition, message):

    if not condition:

        raise ValueError(message)


def _obj(value, name):

    _require(
        isinstance(value, dict),
        f"Invalid {name}"
    )

    return value


def _arr(value, name, limit):

    _require(
        isinstance(value, list)
        and len(value) <= limit,
        f"Invalid {name}"
    )

    return value


def _num(value):

    return (
        type(value) in (int, float)
        and math.isfinite(value)
    )


def _id(value):

    return (
        isinstance(value, str)
        and 1 <= len(value) <= 100
    )


def validate_browser_result(data, video):

    expected_keys = {
        "schema_version",
        "processing_mode",
        "video_metadata",
        "frame_extraction",
        "scene_detection",
        "object_detection",
        "visual_understanding",
        "audio_transcription",
        "integrated_scenes",
        "screenplay",
        "screenplay_text",
        "validation",
        "warnings",
    }

    _require(
        set(data) == expected_keys,
        "Unexpected browser result fields"
    )

    _require(
        type(data["schema_version"]) is int
        and data["schema_version"] == 1
        and data["processing_mode"] == "browser",
        "Unsupported result schema"
    )

    # Video metadata validation

    meta = _obj(
        data["video_metadata"],
        "video metadata"
    )

    duration = meta.get("duration_seconds")

    stored_duration = video.get("duration_seconds")

    _require(
        _num(duration)
        and 0 < duration <= 60.5,
        "Invalid browser video duration"
    )

    _require(
        _num(stored_duration)
        and abs(duration - stored_duration) <= 0.5,
        "Video duration does not match the uploaded video"
    )

    _require(
        type(meta.get("file_size_bytes")) is int
        and meta["file_size_bytes"]
        == video.get("file_size_bytes"),
        "Video file size does not match the uploaded video"
    )

    _require(
        meta.get("original_filename")
        == video.get("original_filename"),
        "Video filename does not match the uploaded video"
    )

    # Frame validation

    frames = _obj(
        data["frame_extraction"],
        "frame extraction"
    )

    records = _arr(
        frames.get("frames"),
        "extracted frames",
        MAX_FRAMES
    )

    _require(
        len(records) > 0
        and frames.get("extracted_frames") == len(records),
        "Frame count does not match"
    )

    interval = frames.get("interval_seconds")

    _require(
        _num(interval)
        and 0.5 <= interval <= 5,
        "Invalid frame interval"
    )

    frame_ids = set()

    for record in records:

        record = _obj(
            record,
            "frame metadata"
        )

        frame_id = record.get("frame_id")

        _require(
            _id(frame_id)
            and frame_id not in frame_ids,
            "Invalid or duplicate frame ID"
        )

        _require(
            _num(record.get("timestamp"))
            and 0 <= record["timestamp"] <= duration + 0.1,
            "Invalid frame timestamp"
        )

        _require(
            "blob" not in record
            and "url" not in record,
            "Frame binaries and object URLs are not stored"
        )

        frame_ids.add(frame_id)

    # Scene validation

    detection = _obj(
        data["scene_detection"],
        "scene detection"
    )

    scenes = _arr(
        detection.get("scenes"),
        "detected scenes",
        MAX_SCENES
    )

    _require(
        bool(scenes)
        and detection.get("total_scenes") == len(scenes),
        "Scene count does not match"
    )

    source = {}

    end_previous = 0.0

    for index, scene in enumerate(scenes, 1):

        scene = _obj(
            scene,
            "detected scene"
        )

        scene_id = scene.get("scene_id")

        start = scene.get("start_seconds")

        end = scene.get("end_seconds")

        _require(
            _id(scene_id)
            and scene_id not in source,
            "Invalid or duplicate scene ID"
        )

        _require(
            _num(start)
            and _num(end)
            and 0 <= start < end <= duration + 0.1
            and start >= end_previous - 0.01
            and abs(start - end_previous) <= 0.1,
            "Invalid or non-contiguous scene timeline"
        )

        _require(
            scene.get("scene_number") == index,
            "Invalid scene number"
        )

        _require(
            _id(scene.get("representative_frame_id"))
            and scene["representative_frame_id"] in frame_ids,
            "Scene representative frame is missing"
        )

        source[scene_id] = (start, end)

        end_previous = end

    _require(
        abs(end_previous - duration) <= 0.1,
        "Scenes do not cover the video duration"
    )

    # Visual analysis validation

    for key in (
        "object_detection",
        "visual_understanding"
    ):

        block = _obj(data[key], key)

        results = _arr(
            block.get("results"),
            key,
            3
        )

        seen = set()

        for record in results:

            record = _obj(record, key)

            scene_id = record.get("scene_id")

            _require(
                _id(scene_id)
                and scene_id in source
                and scene_id not in seen,
                "Invalid sampled scene result"
            )

            seen.add(scene_id)

    # Audio transcription validation

    audio = _obj(
        data["audio_transcription"],
        "audio transcription"
    )

    _require(
        isinstance(audio.get("status"), str)
        and audio["status"] in {
            "completed",
            "skipped_no_audio",
            "skipped_by_user"
        },
        "Invalid audio transcription status"
    )

    transcript = audio.get("transcript")

    _require(
        isinstance(transcript, str),
        "Invalid transcript"
    )

    segments = _arr(
        audio.get("segments"),
        "transcript segments",
        MAX_SEGMENTS
    )

    original = {}

    for segment in segments:

        segment = _obj(
            segment,
            "transcript segment"
        )

        segment_id = segment.get("segment_id")

        _require(
            type(segment_id) is int
            and 1 <= segment_id <= MAX_SEGMENTS
            and segment_id not in original,
            "Invalid dialogue segment ID"
        )

        _require(
            isinstance(segment.get("text"), str),
            "Invalid dialogue text"
        )

        for key in (
            "start_seconds",
            "end_seconds"
        ):

            time = segment.get(key)

            _require(
                time is None
                or (
                    _num(time)
                    and 0 <= time <= duration + 0.5
                ),
                "Invalid dialogue timestamp"
            )

        original[segment_id] = (
            segment["text"],
            segment.get("start_seconds"),
            segment.get("end_seconds")
        )

    if audio["status"] == "skipped_no_audio":

        _require(
            video.get("has_audio") is False,
            "Video metadata reports an audio track"
        )

    if audio["status"] != "completed":

        _require(
            not segments and not transcript,
            "Skipped audio cannot contain dialogue"
        )

    # Integration and screenplay validation

    integrated = _obj(
        data["integrated_scenes"],
        "integrated scenes"
    )

    screenplay = _obj(
        data["screenplay"],
        "screenplay"
    )

    for block in (
        integrated,
        screenplay
    ):

        block_scenes = _arr(
            block.get("scenes"),
            "scene data",
            MAX_SCENES
        )

        _require(
            len(block_scenes) == len(source)
            and block.get("total_scenes") == len(source),
            "Scene count does not match"
        )

        _require(
            block.get("full_transcript") == transcript,
            "Transcript was changed"
        )

        used = set()

        output = []

        for index, scene in enumerate(
            block_scenes,
            1
        ):

            scene = _obj(scene, "scene data")

            scene_id = scene.get("scene_id")

            _require(
                _id(scene_id)
                and scene_id in source
                and scene_id not in used
                and scene_id == list(source)[index - 1],
                "Unknown, out-of-order or repeated scene"
            )

            used.add(scene_id)

            _require(
                scene.get("scene_number") == index
                and (
                    scene.get("start_seconds"),
                    scene.get("end_seconds")
                ) == source[scene_id],
                "Scene timestamps were changed"
            )

            output.extend(
                _arr(
                    scene.get("dialogue"),
                    "scene dialogue",
                    MAX_SEGMENTS
                )
            )

        output.extend(
            _arr(
                block.get("unassigned_dialogue"),
                "unassigned dialogue",
                MAX_SEGMENTS
            )
        )

        seen = set()

        for segment in output:

            segment = _obj(segment, "dialogue")

            segment_id = segment.get("segment_id")

            _require(
                type(segment_id) is int
                and segment_id in original
                and segment_id not in seen,
                "Missing, unknown or repeated dialogue"
            )

            _require(
                (
                    segment.get("text"),
                    segment.get("start_seconds"),
                    segment.get("end_seconds")
                ) == original[segment_id],
                "Dialogue text or timestamps were changed"
            )

            _require(
                segment.get("speaker") == "UNKNOWN SPEAKER",
                "Speaker identity was not established"
            )

            seen.add(segment_id)

        _require(
            seen == set(original),
            "Dialogue segments are missing"
        )

    _require(
        isinstance(data["screenplay_text"], str)
        and bool(data["screenplay_text"].strip()),
        "Screenplay text is missing"
    )

    client_validation = _obj(
        data["validation"],
        "client validation"
    )

    _require(
        client_validation.get("valid") is True,
        "Client structural validation did not pass"
    )

    _arr(
        data["warnings"],
        "warnings",
        100
    )

    return {
        "valid": True,
        "validation_type": "server_structure",
        "factual_accuracy_verified": False,
        "total_scenes": len(source),
        "total_dialogue_segments": len(original),
        "source": "client_generated",
    }