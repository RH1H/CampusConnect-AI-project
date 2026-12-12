from datetime import datetime, timedelta, timezone
from typing import Any
import numpy as np
import pandas as pd
from app.schemas import StudentAcademicSnapshot


FEATURE_COLUMNS: list[str] = [
    "historical_attendance_pct",
    "recent_attendance_pct",
    "attendance_trend_delta",
    "approved_leave_rate",
    "prev_assessment_mean",
    "prev_assessment_recent_mean",
    "prev_assessment_latest",
    "prev_assessment_std",
    "performance_slope",
    "subject_avg_marks",
    "subject_vs_overall_delta",
    "assignment_completion_rate",
    "late_submission_rate",
    "prior_term_score",
    "assessment_count",
    "assignment_count",
    "attendance_session_count",
]

FEATURE_LABELS: dict[str, str] = {
    "historical_attendance_pct": "Historical Attendance (%)",
    "recent_attendance_pct": "Recent 14-Day Attendance (%)",
    "attendance_trend_delta": "Recent Attendance Trend",
    "approved_leave_rate": "Approved Leave Rate (Excused)",
    "prev_assessment_mean": "Historical Assessment Mean",
    "prev_assessment_recent_mean": "Recent Assessment Mean",
    "prev_assessment_latest": "Latest Assessment Score",
    "prev_assessment_std": "Assessment Score Variability",
    "performance_slope": "Performance Improvement/Decline Trend",
    "subject_avg_marks": "Subject Average Marks",
    "subject_vs_overall_delta": "Subject vs Overall Performance Gap",
    "assignment_completion_rate": "Assignment Completion Rate",
    "late_submission_rate": "Late Submission Frequency",
    "prior_term_score": "Previous Academic Term Score",
    "assessment_count": "Completed Assessments Count",
    "assignment_count": "Tracked Assignments Count",
    "attendance_session_count": "Accountable Attendance Sessions",
}


def _to_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def extract_features_from_snapshot(
    snapshot: StudentAcademicSnapshot,
    cutoff_at: datetime | None = None,
    subject_token: str | None = None,
) -> tuple[dict[str, float], dict[str, Any]]:
    """
    Extract leakage-free academic features strictly before `cutoff_at`.
    Approved leave is kept neutral/excused in attendance_pct calculation.
    """
    ref_time = _to_utc(cutoff_at) if cutoff_at else datetime.now(timezone.utc)
    target_subject = subject_token or snapshot.subject_token

    # 1. Attendance features (strictly before cutoff)
    att_records = [
        r for r in snapshot.attendance_records if _to_utc(r.timestamp) < ref_time
    ]
    if target_subject:
        subj_att = [r for r in att_records if r.subject_token in (None, target_subject)]
        if subj_att:
            att_records = subj_att

    total_att = len(att_records)
    approved_leaves = sum(1 for r in att_records if r.status == "approved_leave")
    accountable = [r for r in att_records if r.status != "approved_leave"]
    present_equiv = sum(1.0 for r in accountable if r.status in ("present", "late"))
    historical_att_pct = (present_equiv / len(accountable) * 100.0) if accountable else np.nan
    approved_leave_rate = (approved_leaves / total_att) if total_att > 0 else 0.0

    recent_cutoff = ref_time - timedelta(days=14)
    recent_acc = [r for r in accountable if _to_utc(r.timestamp) >= recent_cutoff]
    prior_acc = [r for r in accountable if _to_utc(r.timestamp) < recent_cutoff]
    recent_att_pct = (
        sum(1.0 for r in recent_acc if r.status in ("present", "late")) / len(recent_acc) * 100.0
        if recent_acc
        else historical_att_pct
    )
    prior_att_pct = (
        sum(1.0 for r in prior_acc if r.status in ("present", "late")) / len(prior_acc) * 100.0
        if prior_acc
        else historical_att_pct
    )
    attendance_trend_delta = (
        recent_att_pct - prior_att_pct
        if not (np.isnan(recent_att_pct) or np.isnan(prior_att_pct))
        else 0.0
    )

    # 2. Assessment features (strictly before cutoff)
    ass_records = sorted(
        [r for r in snapshot.assessment_records if _to_utc(r.timestamp) < ref_time],
        key=lambda r: _to_utc(r.timestamp),
    )
    overall_pcts = [(r.score / r.max_score) * 100.0 for r in ass_records]

    if overall_pcts:
        prev_mean = float(np.mean(overall_pcts))
        prev_latest = float(overall_pcts[-1])
        prev_std = float(np.std(overall_pcts)) if len(overall_pcts) > 1 else 0.0
        recent_slice = overall_pcts[-3:]
        prev_recent_mean = float(np.mean(recent_slice))
        if len(overall_pcts) >= 2:
            x_idx = np.arange(len(overall_pcts), dtype=float)
            slope = float(np.polyfit(x_idx, overall_pcts, 1)[0])
        else:
            slope = 0.0
    else:
        prev_mean = np.nan
        prev_latest = np.nan
        prev_std = np.nan
        prev_recent_mean = np.nan
        slope = 0.0

    # Subject-wise features
    if target_subject:
        subj_pcts = [
            (r.score / r.max_score) * 100.0
            for r in ass_records
            if r.subject_token == target_subject
        ]
        subject_avg = float(np.mean(subj_pcts)) if subj_pcts else prev_mean
    else:
        subject_avg = prev_mean

    subject_vs_overall = (
        subject_avg - prev_mean
        if not (np.isnan(subject_avg) or np.isnan(prev_mean))
        else 0.0
    )

    # 3. Assignment & late submission features (strictly due/submitted before cutoff)
    asg_records = [
        r for r in snapshot.assignment_records if _to_utc(r.due_at) < ref_time
    ]
    if target_subject:
        subj_asg = [r for r in asg_records if r.subject_token in (None, target_subject)]
        if subj_asg:
            asg_records = subj_asg

    asg_count = len(asg_records)
    if asg_count > 0:
        completed = [
            r for r in asg_records
            if r.is_completed or (r.submitted_at is not None and _to_utc(r.submitted_at) <= ref_time)
        ]
        completion_rate = len(completed) / asg_count
        late_count = sum(
            1 for r in completed
            if r.submitted_at is not None and _to_utc(r.submitted_at) > _to_utc(r.due_at)
        )
        late_rate = (late_count / len(completed)) if completed else 0.0
    else:
        completion_rate = np.nan
        late_rate = np.nan

    prior_term = (
        float(snapshot.prior_term_score)
        if snapshot.prior_term_score is not None
        else prev_mean
    )

    features = {
        "historical_attendance_pct": float(historical_att_pct) if not np.isnan(historical_att_pct) else np.nan,
        "recent_attendance_pct": float(recent_att_pct) if not np.isnan(recent_att_pct) else np.nan,
        "attendance_trend_delta": float(attendance_trend_delta),
        "approved_leave_rate": float(approved_leave_rate),
        "prev_assessment_mean": float(prev_mean) if not np.isnan(prev_mean) else np.nan,
        "prev_assessment_recent_mean": float(prev_recent_mean) if not np.isnan(prev_recent_mean) else np.nan,
        "prev_assessment_latest": float(prev_latest) if not np.isnan(prev_latest) else np.nan,
        "prev_assessment_std": float(prev_std) if not np.isnan(prev_std) else np.nan,
        "performance_slope": float(slope),
        "subject_avg_marks": float(subject_avg) if not np.isnan(subject_avg) else np.nan,
        "subject_vs_overall_delta": float(subject_vs_overall),
        "assignment_completion_rate": float(completion_rate) if not np.isnan(completion_rate) else np.nan,
        "late_submission_rate": float(late_rate) if not np.isnan(late_rate) else np.nan,
        "prior_term_score": float(prior_term) if not np.isnan(prior_term) else np.nan,
        "assessment_count": float(len(overall_pcts)),
        "assignment_count": float(asg_count),
        "attendance_session_count": float(len(accountable)),
    }

    diagnostics = {
        "has_assessments": len(overall_pcts) > 0,
        "has_attendance": len(accountable) > 0,
        "has_assignments": asg_count > 0,
        "current_observed_score": prev_recent_mean if not np.isnan(prev_recent_mean) else (
            float(snapshot.prior_term_score) if snapshot.prior_term_score is not None else None
        ),
        "current_observed_attendance": (
            float(historical_att_pct) if not np.isnan(historical_att_pct) else None
        ),
    }
    return features, diagnostics


def snapshots_to_dataframe(feature_dicts: list[dict[str, float]]) -> pd.DataFrame:
    df = pd.DataFrame(feature_dicts)
    for col in FEATURE_COLUMNS:
        if col not in df.columns:
            df[col] = np.nan
    return df[FEATURE_COLUMNS].astype(float)