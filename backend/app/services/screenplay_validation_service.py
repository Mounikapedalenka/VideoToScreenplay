from bisect import bisect_left
from collections import Counter
from datetime import datetime, timezone
from math import isclose
from uuid import uuid4

from pydantic import ValidationError

from app.schemas.screenplay_generation import (
    ScreenplayGenerationResult,
    calculate_screenplay_summary,
)

from app.schemas.scene_integration import (
    SceneIntegrationResult,
)

from app.schemas.screenplay_validation import (
    ScreenplayValidationReport,
    ValidationIssue,
    ValidationCheck,
    ValidationSummary,
)

from app.services.screenplay_generation_service import (
    build_action_units,
    build_scene_heading,
    render_screenplay_text,
)

CHECK_LABELS = {
    "draft_schema": "Screenplay structure",
    "lineage": "Source data consistency",
    "scene_structure": "Scene order and timestamps",
    "actions": "Action and frame evidence",
    "dialogue": "Dialogue and transcript consistency",
    "characters": "Character consistency",
    "rendering": "Screenplay text formatting",
    "uncertainty": "Uncertain information handling",
}

def timestamps_match(
    first: float,
    second: float,
) -> bool:

    return isclose(
        first,
        second,
        rel_tol=0.0,
        abs_tol=0.000001,
    )

def unique_values(values):

    return list(dict.fromkeys(values))

class IssueCollector:

    def __init__(self):

        self.issues = []

        self.executed_checks = set()

    def executed(self, check):

        self.executed_checks.add(check)

    def add(
        self,
        check,
        code,
        message,
        severity="error",
        scene_number=None,
        block_id=None,
        segment_id=None,
        timestamp_seconds=None,
    ):

        self.issues.append(
            ValidationIssue(
                check=check,
                severity=severity,
                code=code,
                message=message,
                scene_number=scene_number,
                block_id=block_id,
                segment_id=segment_id,
                timestamp_seconds=timestamp_seconds,
            )
        )

    def get_checks(self):

        checks = []

        for key, label in CHECK_LABELS.items():

            related_issues = [
                issue
                for issue in self.issues
                if issue.check == key
            ]

            errors = sum(
                issue.severity == "error"
                for issue in related_issues
            )

            reviews = sum(
                issue.severity == "review"
                for issue in related_issues
            )

            if errors:

                status = "failed"

            elif key not in self.executed_checks:

                status = "skipped"

            elif reviews:

                status = "review"

            else:

                status = "passed"

            checks.append(
                ValidationCheck(
                    key=key,
                    label=label,
                    status=status,
                    error_count=errors,
                    review_count=reviews,
                )
            )

        return checks

    def get_summary(self):

        checks = self.get_checks()

        return ValidationSummary(
            total_checks=len(checks),

            passed_checks=sum(
                check.status == "passed"
                for check in checks
            ),

            failed_checks=sum(
                check.status == "failed"
                for check in checks
            ),

            review_checks=sum(
                check.status == "review"
                for check in checks
            ),

            skipped_checks=sum(
                check.status == "skipped"
                for check in checks
            ),

            error_count=sum(
                issue.severity == "error"
                for issue in self.issues
            ),

            review_count=sum(
                issue.severity == "review"
                for issue in self.issues
            ),
        )

class ScreenplayValidationService:

    # -------------------------------------------------
    # 1. Validate draft structure
    # -------------------------------------------------

    def parse_draft(
        self,
        raw_result,
        collector: IssueCollector,
    ):

        collector.executed("draft_schema")

        try:

            return (
                ScreenplayGenerationResult.model_validate(
                    raw_result
                )
            )

        except ValidationError as exc:

            errors = exc.errors(
                include_url=False,
                include_context=False,
                include_input=False,
            )

            for error in errors[:50]:

                location = ".".join(
                    str(part)
                    for part in error.get("loc", ())
                )

                collector.add(
                    check="draft_schema",

                    code="INVALID_SCREENPLAY_SCHEMA",

                    message=(
                        f"Invalid screenplay field: "
                        f"{location or 'root'} "
                        f"({error['type']})"
                    ),
                )

            if len(errors) > 50:

                collector.add(
                    check="draft_schema",

                    code="ADDITIONAL_SCHEMA_ERRORS",

                    message=(
                        "Additional schema errors "
                        f"not displayed: "
                        f"{len(errors) - 50}"
                    ),
                )

            return None

    # -------------------------------------------------
    # 2. Validate source versions
    # -------------------------------------------------

    def validate_lineage(
        self,
        draft,
        integration,
        draft_document,
        collector,
    ):

        collector.executed("lineage")

        comparisons = [
            (
                draft.video_id == integration.video_id,
                "VIDEO_ID_MISMATCH",
                "Screenplay belongs to a different video.",
            ),
            (
                draft.generation_run_id
                == draft_document.get("run_id"),
                "GENERATION_RUN_MISMATCH",
                "Screenplay generation run ID is invalid.",
            ),
            (
                draft.integration_run_id
                == integration.integration_run_id,
                "INTEGRATION_RUN_MISMATCH",
                "Screenplay uses outdated integrated data.",
            ),
            (
                draft.source_runs == integration.source_runs,
                "SOURCE_RUNS_MISMATCH",
                "One or more source processing versions differ.",
            ),
            (
                timestamps_match(
                    draft.duration_seconds,
                    integration.duration_seconds,
                ),
                "VIDEO_DURATION_MISMATCH",
                "Screenplay video duration does not match the source.",
            ),
            (
                draft.language == integration.language,
                "LANGUAGE_MISMATCH",
                "Screenplay language differs from transcript metadata.",
            ),
        ]

        for condition, code, message in comparisons:

            if not condition:

                collector.add(
                    check="lineage",
                    code=code,
                    message=message,
                )

        expected_model = draft_document.get(
            "model_name"
        )

        if (
            expected_model
            and draft.model_name != expected_model
        ):

            collector.add(
                check="lineage",

                code="MODEL_NAME_MISMATCH",

                message=(
                    "Screenplay model metadata "
                    "does not match the generation record."
                ),
            )

        title_override = draft_document.get(
            "title_override"
        )

        if title_override is not None:

            if (
                draft.title_source != "user"
                or draft.title != title_override
            ):

                collector.add(
                    check="lineage",

                    code="USER_TITLE_CHANGED",

                    message=(
                        "The screenplay does not preserve "
                        "the requested user title."
                    ),
                )

        elif draft.title_source == "user":

            collector.add(
                check="lineage",

                code="UNKNOWN_USER_TITLE",

                message=(
                    "The screenplay claims a user title "
                    "but no title override was recorded."
                ),
            )

    # -------------------------------------------------
    # 3. Validate scene order and timestamps
    # -------------------------------------------------

    def validate_scene_structure(
        self,
        draft,
        integration,
        collector,
    ):

        collector.executed("scene_structure")

        expected_numbers = [
            scene.scene_number
            for scene in integration.scenes
        ]

        actual_numbers = [
            scene.scene_number
            for scene in draft.scenes
        ]

        if actual_numbers != expected_numbers:

            collector.add(
                check="scene_structure",

                code="SCENE_ORDER_MISMATCH",

                message=(
                    "Scene count or scene order differs "
                    "from the detected scenes."
                ),
            )

        source_scenes = {
            scene.scene_number: scene
            for scene in integration.scenes
        }

        for scene in draft.scenes:

            source = source_scenes.get(
                scene.scene_number
            )

            if source is None:

                collector.add(
                    check="scene_structure",

                    code="UNKNOWN_SCENE",

                    message="Scene does not exist in the source.",

                    scene_number=scene.scene_number,
                )

                continue

            if not timestamps_match(
                scene.start_time,
                source.start_time,
            ):

                collector.add(
                    check="scene_structure",

                    code="SCENE_START_MISMATCH",

                    message="Scene start time was changed.",

                    scene_number=scene.scene_number,

                    timestamp_seconds=source.start_time,
                )

            if not timestamps_match(
                scene.end_time,
                source.end_time,
            ):

                collector.add(
                    check="scene_structure",

                    code="SCENE_END_MISMATCH",

                    message="Scene end time was changed.",

                    scene_number=scene.scene_number,

                    timestamp_seconds=source.start_time,
                )

            expected_heading = build_scene_heading(
                source
            )

            if scene.heading != expected_heading:

                collector.add(
                    check="scene_structure",

                    code="UNSUPPORTED_SCENE_HEADING",

                    message=(
                        "Scene heading is not derived "
                        "from the integrated visual evidence."
                    ),

                    scene_number=scene.scene_number,

                    timestamp_seconds=source.start_time,
                )

            if (
                scene.setting_type
                != source.visual.setting_type

                or scene.location_hint
                != source.visual.location_hint

                or scene.time_of_day is not None
            ):

                collector.add(
                    check="scene_structure",

                    code="UNSUPPORTED_SETTING_INFORMATION",

                    message=(
                        "Scene setting, location or time "
                        "of day contains unsupported information."
                    ),

                    scene_number=scene.scene_number,
                )

            expected_order = sorted(
                scene.blocks,

                key=lambda block: (
                    block.anchor_time,
                    0 if block.type == "action" else 1,
                ),
            )

            if scene.blocks != expected_order:

                collector.add(
                    check="scene_structure",

                    code="BLOCK_ORDER_MISMATCH",

                    message=(
                        "Screenplay blocks are not "
                        "in chronological order."
                    ),

                    scene_number=scene.scene_number,
                )

            for block in scene.blocks:

                if (
                    block.anchor_time
                    < source.start_time - 0.000001

                    or block.anchor_time
                    > source.end_time + 0.000001
                ):

                    collector.add(
                        check="scene_structure",

                        code="BLOCK_OUTSIDE_SCENE",

                        message=(
                            "The block timestamp is "
                            "outside its scene."
                        ),

                        scene_number=scene.scene_number,

                        block_id=block.block_id,
                    )

    # -------------------------------------------------
    # 4. Validate actions and frame evidence
    # -------------------------------------------------

    def validate_actions(
        self,
        draft,
        integration,
        collector,
    ):

        collector.executed("actions")

        source_scenes = {
            scene.scene_number: scene
            for scene in integration.scenes
        }

        transcript_map = {
            segment.segment_id: segment
            for segment in integration.dialogue
        }

        for scene in draft.scenes:

            source = source_scenes.get(
                scene.scene_number
            )

            if source is None:

                continue

            # Reconstruct canonical Stage 11 action units
            # from Stage 10 evidence.

            units = build_action_units(source)

            source_to_unit = {}

            for index, unit in enumerate(units):

                for source_id in unit.source_ids:

                    source_to_unit[source_id] = index

            allowed_frames = {
                frame.frame_id
                for frame in source.visual.sampled_frames
            }

            dialogue_times = sorted(
                max(
                    source.start_time,
                    transcript_map[ref.segment_id].start_time,
                )
                for ref in source.dialogue_refs
                if (
                    ref.is_primary
                    and ref.segment_id in transcript_map
                )
            )

            seen_units = []

            action_blocks = [
                block
                for block in scene.blocks
                if block.type == "action"
            ]

            if scene.missing_visual != (len(units) == 0):

                collector.add(
                    check="actions",

                    code="VISUAL_AVAILABILITY_MISMATCH",

                    message=(
                        "The missing visual information "
                        "flag is incorrect."
                    ),

                    scene_number=scene.scene_number,
                )

            for block in action_blocks:

                unknown_ids = [
                    source_id
                    for source_id in block.source_ids
                    if source_id not in source_to_unit
                ]

                if unknown_ids:

                    collector.add(
                        check="actions",

                        code="UNKNOWN_ACTION_SOURCE",

                        message=(
                            "Action references evidence "
                            "that does not belong to the scene."
                        ),

                        scene_number=scene.scene_number,

                        block_id=block.block_id,

                        timestamp_seconds=source.start_time,
                    )

                    continue

                if not block.source_ids:

                    collector.add(
                        check="actions",

                        code="MISSING_ACTION_SOURCE",

                        message=(
                            "Action has no source evidence."
                        ),

                        scene_number=scene.scene_number,

                        block_id=block.block_id,
                    )

                    continue

                indexes = unique_values(
                    source_to_unit[source_id]
                    for source_id in block.source_ids
                )

                expected_indexes = list(
                    range(
                        min(indexes),
                        max(indexes) + 1,
                    )
                )

                if (
                    indexes != expected_indexes
                    or len(indexes) > 3
                ):

                    collector.add(
                        check="actions",

                        code="INVALID_ACTION_GROUP",

                        message=(
                            "Action group contains reordered, "
                            "non-contiguous or excessive "
                            "source observations."
                        ),

                        scene_number=scene.scene_number,

                        block_id=block.block_id,
                    )

                selected_units = [
                    units[index]
                    for index in indexes
                ]

                seen_units.extend(indexes)

                expected_source_ids = unique_values(
                    source_id
                    for unit in selected_units
                    for source_id in unit.source_ids
                )

                if (
                    block.source_ids
                    != expected_source_ids
                ):

                    collector.add(
                        check="actions",

                        code="ACTION_SOURCE_MISMATCH",

                        message=(
                            "Action does not preserve "
                            "all required source references."
                        ),

                        scene_number=scene.scene_number,

                        block_id=block.block_id,
                    )

                expected_text = " ".join(
                    unit.text
                    for unit in selected_units
                )

                if block.text != expected_text:

                    collector.add(
                        check="actions",

                        code="UNSUPPORTED_ACTION_TEXT",

                        message=(
                            "Action text differs from "
                            "the canonical visual observations."
                        ),

                        scene_number=scene.scene_number,

                        block_id=block.block_id,

                        timestamp_seconds=min(
                            unit.anchor_time
                            for unit in selected_units
                        ),
                    )

                expected_frames = unique_values(
                    frame_id
                    for unit in selected_units
                    for frame_id in unit.evidence_frame_ids
                )

                if (
                    block.evidence_frame_ids
                    != expected_frames

                    or not set(
                        block.evidence_frame_ids
                    ).issubset(allowed_frames)
                ):

                    collector.add(
                        check="actions",

                        code="INVALID_FRAME_EVIDENCE",

                        message=(
                            "Action frame references are "
                            "missing, modified or unsupported."
                        ),

                        scene_number=scene.scene_number,

                        block_id=block.block_id,
                    )

                expected_anchor = min(
                    unit.anchor_time
                    for unit in selected_units
                )

                if not timestamps_match(
                    block.anchor_time,
                    expected_anchor,
                ):

                    collector.add(
                        check="actions",

                        code="ACTION_TIMESTAMP_MISMATCH",

                        message=(
                            "Action timestamp does not "
                            "match its evidence."
                        ),

                        scene_number=scene.scene_number,

                        block_id=block.block_id,

                        timestamp_seconds=expected_anchor,
                    )

                buckets = {
                    bisect_left(
                        dialogue_times,
                        unit.anchor_time,
                    )
                    for unit in selected_units
                }

                if len(buckets) > 1:

                    collector.add(
                        check="actions",

                        code="ACTION_CROSSES_DIALOGUE",

                        message=(
                            "An action paragraph combines "
                            "observations across a dialogue boundary."
                        ),

                        scene_number=scene.scene_number,

                        block_id=block.block_id,
                    )

            expected_units = list(
                range(len(units))
            )

            if seen_units != expected_units:

                collector.add(
                    check="actions",

                    code="ACTION_COVERAGE_MISMATCH",

                    message=(
                        "One or more action observations "
                        "are missing, duplicated or reordered."
                    ),

                    scene_number=scene.scene_number,

                    timestamp_seconds=source.start_time,
                )

    # -------------------------------------------------
    # 5. Validate dialogue
    # -------------------------------------------------

    def validate_dialogue(
        self,
        draft,
        integration,
        collector,
    ):

        collector.executed("dialogue")

        transcript_map = {
            segment.segment_id: segment
            for segment in integration.dialogue
        }

        source_scenes = {
            scene.scene_number: scene
            for scene in integration.scenes
        }

        used_transcripts = Counter()

        for scene in draft.scenes:

            source = source_scenes.get(
                scene.scene_number
            )

            expected_continuations = []

            if source is not None:

                expected_continuations = [
                    reference.segment_id
                    for reference in source.dialogue_refs
                    if not reference.is_primary
                ]

                if (
                    scene.continued_dialogue_ids
                    != expected_continuations
                ):

                    collector.add(
                        check="dialogue",

                        code="CONTINUED_DIALOGUE_MISMATCH",

                        message=(
                            "Cross-scene dialogue references "
                            "do not match the source."
                        ),

                        scene_number=scene.scene_number,
                    )

            for block in scene.blocks:

                if block.type != "dialogue":

                    continue

                used_transcripts[
                    block.segment_id
                ] += 1

                segment = transcript_map.get(
                    block.segment_id
                )

                if segment is None:

                    collector.add(
                        check="dialogue",

                        code="UNSUPPORTED_DIALOGUE",

                        message=(
                            "Dialogue does not exist "
                            "in the Whisper transcript."
                        ),

                        scene_number=scene.scene_number,

                        block_id=block.block_id,

                        segment_id=block.segment_id,
                    )

                    continue

                if block.text != segment.text:

                    collector.add(
                        check="dialogue",

                        code="DIALOGUE_TEXT_MISMATCH",

                        message=(
                            "Dialogue text differs from "
                            "the original transcript."
                        ),

                        scene_number=scene.scene_number,

                        block_id=block.block_id,

                        segment_id=block.segment_id,

                        timestamp_seconds=segment.start_time,
                    )

                if not (
                    timestamps_match(
                        block.start_time,
                        segment.start_time,
                    )

                    and timestamps_match(
                        block.end_time,
                        segment.end_time,
                    )
                ):

                    collector.add(
                        check="dialogue",

                        code="DIALOGUE_TIMESTAMP_MISMATCH",

                        message=(
                            "Dialogue start or end "
                            "timestamp was modified."
                        ),

                        scene_number=scene.scene_number,

                        segment_id=block.segment_id,

                        timestamp_seconds=segment.start_time,
                    )

                if (
                    scene.scene_number
                    != segment.primary_scene_number
                ):

                    collector.add(
                        check="dialogue",

                        code="WRONG_DIALOGUE_SCENE",

                        message=(
                            "Dialogue was assigned "
                            "to the wrong primary scene."
                        ),

                        scene_number=scene.scene_number,

                        segment_id=block.segment_id,
                    )

                if (
                    block.scene_numbers
                    != segment.scene_numbers

                    or block.crosses_scene_boundary
                    != segment.crosses_scene_boundary
                ):

                    collector.add(
                        check="dialogue",

                        code="DIALOGUE_SCENE_REFERENCE_MISMATCH",

                        message=(
                            "Dialogue scene references "
                            "do not match integrated evidence."
                        ),

                        scene_number=scene.scene_number,

                        segment_id=block.segment_id,
                    )

                if source is not None:

                    expected_anchor = max(
                        source.start_time,
                        segment.start_time,
                    )

                    if not timestamps_match(
                        block.anchor_time,
                        expected_anchor,
                    ):

                        collector.add(
                            check="dialogue",

                            code="DIALOGUE_ANCHOR_MISMATCH",

                            message=(
                                "Dialogue anchor timestamp "
                                "is incorrect."
                            ),

                            scene_number=scene.scene_number,

                            segment_id=block.segment_id,
                        )

                # Stage 9 does not establish speaker identity.
                # Never guess who said the dialogue.

                if (
                    block.speaker != "UNKNOWN SPEAKER"

                    or block.speaker_id is not None
                ):

                    collector.add(
                        check="dialogue",

                        code="UNSUPPORTED_SPEAKER",

                        message=(
                            "Speaker identity was assigned "
                            "without sufficient evidence."
                        ),

                        scene_number=scene.scene_number,

                        segment_id=block.segment_id,
                    )

        for segment in integration.dialogue:

            count = used_transcripts.get(
                segment.segment_id,
                0,
            )

            if count == 0:

                collector.add(
                    check="dialogue",

                    code="MISSING_DIALOGUE",

                    message=(
                        "An extracted transcript segment "
                        "is missing from the screenplay."
                    ),

                    scene_number=(
                        segment.primary_scene_number
                    ),

                    segment_id=segment.segment_id,

                    timestamp_seconds=segment.start_time,
                )

            elif count > 1:

                collector.add(
                    check="dialogue",

                    code="DUPLICATED_DIALOGUE",

                    message=(
                        "A transcript segment appears "
                        "more than once in the screenplay."
                    ),

                    segment_id=segment.segment_id,

                    timestamp_seconds=segment.start_time,
                )

    # -------------------------------------------------
    # 6. Validate character IDs
    # -------------------------------------------------

    def validate_characters(
        self,
        draft,
        integration,
        collector,
    ):

        collector.executed("characters")

        source_scenes = {
            scene.scene_number: scene
            for scene in integration.scenes
        }

        for scene in draft.scenes:

            source = source_scenes.get(
                scene.scene_number
            )

            if source is None:

                continue

            expected_ids = {
                character.character_id
                for character in source.characters
            }

            actual_ids = set(
                scene.character_ids
            )

            if expected_ids != actual_ids:

                collector.add(
                    check="characters",

                    code="CHARACTER_ID_MISMATCH",

                    message=(
                        "Character IDs are missing "
                        "or not supported by Stage 7 tracking."
                    ),

                    scene_number=scene.scene_number,

                    timestamp_seconds=source.start_time,
                )

            if (
                len(scene.character_ids)
                != len(actual_ids)
            ):

                collector.add(
                    check="characters",

                    code="DUPLICATED_CHARACTER_ID",

                    message=(
                        "A character ID is repeated "
                        "within the same scene."
                    ),

                    scene_number=scene.scene_number,
                )

    # -------------------------------------------------
    # 7. Validate rendered screenplay
    # -------------------------------------------------

    def validate_rendering(
        self,
        draft,
        collector,
    ):

        collector.executed("rendering")

        expected_summary = (
            calculate_screenplay_summary(
                draft.scenes
            )
        )

        if draft.summary != expected_summary:

            collector.add(
                check="rendering",

                code="SCREENPLAY_SUMMARY_MISMATCH",

                message=(
                    "Screenplay statistics do not "
                    "match the structured scenes."
                ),
            )

        expected_text = render_screenplay_text(
            draft.title,
            draft.scenes,
        )

        if draft.screenplay_text != expected_text:

            collector.add(
                check="rendering",

                code="SCREENPLAY_RENDER_MISMATCH",

                message=(
                    "Rendered screenplay text "
                    "differs from its structured content."
                ),
            )

    # -------------------------------------------------
    # 8. Handle uncertain information
    # -------------------------------------------------

    def validate_uncertainty(
        self,
        draft,
        integration,
        collector,
    ):

        collector.executed("uncertainty")

        collector.add(
            check="uncertainty",

            severity="review",

            code="HUMAN_REVIEW_REQUIRED",

            message=(
                "AI-generated visual observations and "
                "speech transcripts require human review. "
                "Passing validation does not independently "
                "prove that the events occurred as described."
            ),
        )

        if draft.title_source == "llm":

            collector.add(
                check="uncertainty",

                severity="review",

                code="CREATIVE_TITLE",

                message=(
                    "The AI-generated title is a "
                    "creative suggestion, not verified evidence."
                ),
            )

        if integration.dialogue:

            collector.add(
                check="uncertainty",

                severity="review",

                code="UNCONFIRMED_SPEAKERS",

                message=(
                    "Speaker identities have not been "
                    "established and must remain unknown."
                ),
            )

        if integration.audio_status == "no_audio":

            collector.add(
                check="uncertainty",

                severity="review",

                code="NO_AUDIO_AVAILABLE",

                message=(
                    "The video has no available audio stream. "
                    "Dialogue cannot be independently checked."
                ),
            )

        elif (
            integration.audio_status
            == "no_speech_detected"
        ):

            collector.add(
                check="uncertainty",

                severity="review",

                code="NO_SPEECH_DETECTED",

                message=(
                    "Whisper did not detect speech. "
                    "This does not prove that no speech exists."
                ),
            )

        if any(
            scene.time_of_day is None
            for scene in draft.scenes
        ):

            collector.add(
                check="uncertainty",

                severity="review",

                code="UNKNOWN_TIME_OF_DAY",

                message=(
                    "Time of day is unknown and "
                    "has not been invented."
                ),
            )

        for scene in integration.scenes:

            if (
                scene.visual.parse_status != "parsed"
                or not build_action_units(scene)
            ):

                collector.add(
                    check="uncertainty",

                    severity="review",

                    code="INSUFFICIENT_VISUAL_INFORMATION",

                    message=(
                        "The scene has insufficient structured "
                        "visual information."
                    ),

                    scene_number=scene.scene_number,

                    timestamp_seconds=scene.start_time,
                )

            if (
                scene.visual.setting_type == "uncertain"

                or not scene.visual.location_hint
            ):

                collector.add(
                    check="uncertainty",

                    severity="review",

                    code="UNCONFIRMED_LOCATION",

                    message=(
                        "Scene location or setting "
                        "could not be established reliably."
                    ),

                    scene_number=scene.scene_number,

                    timestamp_seconds=scene.start_time,
                )

        if any(
            segment.crosses_scene_boundary
            for segment in integration.dialogue
        ):

            collector.add(
                check="uncertainty",

                severity="review",

                code="CROSS_SCENE_DIALOGUE_REVIEW",

                message=(
                    "Some dialogue spans multiple scenes. "
                    "Review the original audio near transitions."
                ),
            )

        if integration.summary.character_track_count > 0:

            collector.add(
                check="uncertainty",

                severity="review",

                code="SCENE_LOCAL_CHARACTER_TRACKS",

                message=(
                    "Character IDs represent anonymous "
                    "scene-local tracks, not verified personal "
                    "identities or cross-scene identities."
                ),
            )

    # -------------------------------------------------
    # 9. Generate the validation report
    # -------------------------------------------------

    def validate_screenplay(
        self,
        integration: SceneIntegrationResult,
        draft_document: dict,
        source_fingerprint: str,
    ) -> ScreenplayValidationReport:

        collector = IssueCollector()

        draft = self.parse_draft(
            draft_document.get("result"),
            collector,
        )

        if draft is not None:

            self.validate_lineage(
                draft,
                integration,
                draft_document,
                collector,
            )

            self.validate_scene_structure(
                draft,
                integration,
                collector,
            )

            self.validate_actions(
                draft,
                integration,
                collector,
            )

            self.validate_dialogue(
                draft,
                integration,
                collector,
            )

            self.validate_characters(
                draft,
                integration,
                collector,
            )

            self.validate_rendering(
                draft,
                collector,
            )

            self.validate_uncertainty(
                draft,
                integration,
                collector,
            )

        summary = collector.get_summary()

        outcome = (
            "failed"
            if summary.error_count > 0
            else "passed_with_review"
        )

        return ScreenplayValidationReport(
            validation_run_id=str(uuid4()),

            video_id=integration.video_id,

            generation_run_id=str(
                draft_document["run_id"]
            ),

            integration_run_id=(
                integration.integration_run_id
            ),

            source_fingerprint=source_fingerprint,

            outcome=outcome,

            summary=summary,

            checks=collector.get_checks(),

            issues=collector.issues,

            review_required=True,

            generated_at=datetime.now(
                timezone.utc
            ),
        )

screenplay_validation_service = (
    ScreenplayValidationService()
)