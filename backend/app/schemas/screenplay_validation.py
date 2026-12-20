from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

ValidationSeverity = Literal["error", "review"]

ValidationCheckKey = Literal[
    "draft_schema",
    "lineage",
    "scene_structure",
    "actions",
    "dialogue",
    "characters",
    "rendering",
    "uncertainty",
]

ValidationCheckStatus = Literal[
    "passed",
    "failed",
    "review",
    "skipped",
]

ValidationOutcome = Literal[
    "passed_with_review",
    "failed",
]

class ValidationIssue(BaseModel):

    check: ValidationCheckKey

    severity: ValidationSeverity

    code: str

    message: str

    scene_number: int | None = None

    block_id: str | None = None

    segment_id: str | None = None

    timestamp_seconds: float | None = None

class ValidationCheck(BaseModel):

    key: ValidationCheckKey

    label: str

    status: ValidationCheckStatus

    error_count: int = Field(default=0, ge=0)

    review_count: int = Field(default=0, ge=0)

class ValidationSummary(BaseModel):

    total_checks: int = Field(ge=0)

    passed_checks: int = Field(ge=0)

    failed_checks: int = Field(ge=0)

    review_checks: int = Field(ge=0)

    skipped_checks: int = Field(ge=0)

    error_count: int = Field(ge=0)

    review_count: int = Field(ge=0)

class ScreenplayValidationReport(BaseModel):

    schema_version: Literal["1.0"] = "1.0"

    validation_run_id: str

    video_id: str

    generation_run_id: str

    integration_run_id: str

    source_fingerprint: str

    outcome: ValidationOutcome

    summary: ValidationSummary

    checks: list[ValidationCheck]

    issues: list[ValidationIssue]

    review_required: Literal[True] = True

    validation_scope: str = (
        "Consistency with extracted video evidence "
        "and audio transcripts. "
        "Not independent factual verification."
    )

    generated_at: datetime

class ScreenplayValidationStatus(BaseModel):

    video_id: str

    status: Literal[
        "blocked",
        "ready",
        "completed",
        "outdated",
    ]

    can_validate: bool = False

    generation_run_id: str | None = None

    integration_run_id: str | None = None

    source_fingerprint: str | None = None

    outcome: ValidationOutcome | None = None

    summary: ValidationSummary | None = None

    message: str

    updated_at: datetime | None = None