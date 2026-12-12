from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field, field_validator


RiskCategory = Literal["low", "moderate", "high", "insufficient_data"]
SufficiencyStatus = Literal["sufficient", "insufficient_data", "fallback_rule_based"]
PredictionTarget = Literal[
    "future_assessment_score",
    "future_performance_trend",
    "academic_risk_probability",
    "subject_risk_probability",
    "attendance_forecast",
]


class AttendanceRecord(BaseModel):
    timestamp: datetime
    status: Literal["present", "absent", "late", "approved_leave"]
    subject_token: str | None = None


class AssessmentRecord(BaseModel):
    timestamp: datetime
    score: float = Field(..., ge=0.0)
    max_score: float = Field(..., gt=0.0)
    subject_token: str | None = None
    assessment_type: str | None = None


class AssignmentRecord(BaseModel):
    due_at: datetime
    submitted_at: datetime | None = None
    score: float | None = Field(default=None, ge=0.0)
    max_score: float | None = Field(default=None, gt=0.0)
    subject_token: str | None = None
    is_completed: bool = False


class StudentAcademicSnapshot(BaseModel):
    """Minimized, de-identified student history sent by Node.js."""

    student_token: str = Field(..., min_length=1, max_length=128)
    institution_token: str = Field(..., min_length=1, max_length=128)
    subject_token: str | None = Field(default=None, max_length=128)
    prior_term_score: float | None = Field(default=None, ge=0.0, le=100.0)
    attendance_records: list[AttendanceRecord] = Field(default_factory=list)
    assessment_records: list[AssessmentRecord] = Field(default_factory=list)
    assignment_records: list[AssignmentRecord] = Field(default_factory=list)
    rule_based_risk_score: float | None = Field(default=None, ge=0.0, le=100.0)
    rule_based_risk_category: Literal["low", "moderate", "high"] | None = None


class ChronologicalTrainingSample(BaseModel):
    """Pre-aligned longitudinal observation built from historical student records."""

    student_token: str = Field(..., min_length=1, max_length=128)
    institution_token: str = Field(..., min_length=1, max_length=128)
    subject_token: str | None = None
    cutoff_at: datetime
    snapshot: StudentAcademicSnapshot
    target_timestamp: datetime
    target_next_score: float | None = Field(default=None, ge=0.0, le=100.0)
    target_next_attendance_pct: float | None = Field(default=None, ge=0.0, le=100.0)
    target_is_at_risk: int | None = Field(default=None, ge=0, le=1)

    @field_validator("target_timestamp")
    @classmethod
    def check_strictly_chronological(cls, v: datetime, info: Any) -> datetime:
        cutoff = info.data.get("cutoff_at")
        if cutoff and v <= cutoff:
            raise ValueError("target_timestamp must be strictly greater than cutoff_at to prevent data leakage.")
        return v


class TrainRequest(BaseModel):
    institution_token: str = Field(..., min_length=1, max_length=128)
    forecast_horizon_days: int = Field(default=30, ge=7, le=180)
    risk_score_threshold: float = Field(default=50.0, ge=10.0, le=90.0)
    samples: list[ChronologicalTrainingSample] = Field(default_factory=list)
    requested_by_role: str = Field(default="admin")


class TrainJobAcceptedResponse(BaseModel):
    job_id: str
    status: Literal["queued", "running", "completed", "insufficient_data", "failed"]
    institution_token: str
    submitted_at: datetime
    sample_count: int


class TrainJobStatusResponse(BaseModel):
    job_id: str
    institution_token: str
    status: Literal["queued", "running", "completed", "insufficient_data", "failed"]
    submitted_at: datetime
    started_at: datetime | None = None
    completed_at: datetime | None = None
    message: str
    result: dict[str, Any] | None = None
    error: str | None = None


class ContributingFactor(BaseModel):
    feature: str
    label: str
    observed_value: float | None = None
    impact: float
    direction: Literal["increases_risk_or_lowers_score", "decreases_risk_or_raises_score", "neutral"]
    explanation: str


class UncertaintyInfo(BaseModel):
    supported: bool
    method: str | None = None
    lower_bound: float | None = None
    upper_bound: float | None = None
    std_estimate: float | None = None
    note: str


class PredictionItem(BaseModel):
    student_token: str
    subject_token: str | None = None
    prediction_target: PredictionTarget
    forecast_horizon: str
    is_prediction: bool = True
    predicted_value: float | None = None
    current_observed_value: float | None = None
    risk_probability: float | None = None
    is_probability_calibrated: bool = False
    risk_category: RiskCategory
    contributing_factors: list[ContributingFactor] = Field(default_factory=list)
    global_feature_importance: list[dict[str, Any]] = Field(default_factory=list)
    uncertainty: UncertaintyInfo
    model_version: str | None = None
    prediction_timestamp: datetime
    data_sufficiency_status: SufficiencyStatus
    notes: list[str] = Field(default_factory=list)


class PredictRequest(BaseModel):
    institution_token: str
    forecast_horizon_days: int = Field(default=30, ge=7, le=180)
    as_of: datetime | None = None
    snapshot: StudentAcademicSnapshot
    include_subject_predictions: bool = True
    include_attendance_forecast: bool = True


class PredictBatchRequest(BaseModel):
    institution_token: str
    forecast_horizon_days: int = Field(default=30, ge=7, le=180)
    as_of: datetime | None = None
    snapshots: list[StudentAcademicSnapshot] = Field(..., min_length=1, max_length=500)
    include_subject_predictions: bool = False


class PredictResponse(BaseModel):
    institution_token: str
    student_token: str
    predictions: list[PredictionItem]


class PredictBatchResponse(BaseModel):
    institution_token: str
    count: int
    results: list[PredictResponse]


class WhatIfScenario(BaseModel):
    target_attendance_pct: float | None = Field(default=None, ge=0.0, le=100.0)
    target_assignment_completion_rate: float | None = Field(default=None, ge=0.0, le=1.0)
    target_late_submission_rate: float | None = Field(default=None, ge=0.0, le=1.0)
    assessment_score_delta: float | None = Field(default=None, ge=-50.0, le=50.0)


class WhatIfRequest(BaseModel):
    institution_token: str
    forecast_horizon_days: int = Field(default=30, ge=7, le=180)
    as_of: datetime | None = None
    snapshot: StudentAcademicSnapshot
    scenario: WhatIfScenario


class WhatIfResponse(BaseModel):
    institution_token: str
    student_token: str
    data_sufficiency_status: SufficiencyStatus
    model_version: str | None = None
    baseline_predicted_score: float | None = None
    scenario_predicted_score: float | None = None
    score_delta: float | None = None
    baseline_risk_probability: float | None = None
    scenario_risk_probability: float | None = None
    risk_probability_delta: float | None = None
    is_probability_calibrated: bool = False
    modified_features: dict[str, dict[str, float | None]]
    disclaimer: str = (
        "Hypothetical estimate generated by statistical ML models based on historical patterns. "
        "This is not a guaranteed or causal outcome."
    )