from datetime import datetime, timedelta, timezone
from pathlib import Path
import pytest
from app.config import settings
from app.ml.features import extract_features_from_snapshot
from app.ml.predictor import predict_for_student
from app.ml.trainer import run_training_pipeline
from app.ml.what_if import run_what_if_simulation
from app.schemas import (
    AssessmentRecord,
    AssignmentRecord,
    AttendanceRecord,
    ChronologicalTrainingSample,
    StudentAcademicSnapshot,
    WhatIfScenario,
)


def _build_fixture_samples(n_students: int = 22, per_student: int = 4) -> list[ChronologicalTrainingSample]:
    base_time = datetime(2025, 1, 10, tzinfo=timezone.utc)
    samples: list[ChronologicalTrainingSample] = []
    for s_idx in range(n_students):
        att_prob = 0.35 + (s_idx / max(1, n_students - 1)) * 0.60
        for step in range(per_student):
            cutoff = base_time + timedelta(days=30 * (step + 1))
            att_recs = []
            for d in range(10):
                status = "approved_leave" if d == 0 else ("present" if (d / 10.0) < att_prob else "absent")
                att_recs.append(AttendanceRecord(timestamp=cutoff - timedelta(days=15 - d), status=status))

            base_score = 20.0 + att_prob * 65.0 + (step * 1.5)
            ass_recs = [
                AssessmentRecord(timestamp=cutoff - timedelta(days=20), score=base_score - 3, max_score=100.0, subject_token="subj-math"),
                AssessmentRecord(timestamp=cutoff - timedelta(days=5), score=base_score, max_score=100.0, subject_token="subj-math"),
                # Future record strictly after cutoff to verify leakage exclusion
                AssessmentRecord(timestamp=cutoff + timedelta(days=5), score=99.0, max_score=100.0, subject_token="subj-math"),
            ]
            asg_recs = [
                AssignmentRecord(
                    due_at=cutoff - timedelta(days=7),
                    submitted_at=cutoff - timedelta(days=8) if att_prob > 0.65 else None,
                    is_completed=att_prob > 0.65,
                    subject_token="subj-math",
                )
            ]
            snap = StudentAcademicSnapshot(
                student_token=f"stu-{s_idx}",
                institution_token="inst-test",
                subject_token="subj-math",
                prior_term_score=base_score - 2,
                attendance_records=att_recs,
                assessment_records=ass_recs,
                assignment_records=asg_recs,
            )
            next_score = min(100.0, max(0.0, base_score + (2.0 if att_prob > 0.70 else -4.0)))
            samples.append(
                ChronologicalTrainingSample(
                    student_token=f"stu-{s_idx}",
                    institution_token="inst-test",
                    subject_token="subj-math",
                    cutoff_at=cutoff,
                    snapshot=snap,
                    target_timestamp=cutoff + timedelta(days=20),
                    target_next_score=next_score,
                    target_next_attendance_pct=att_prob * 100.0,
                    target_is_at_risk=int(next_score < 60.0),
                )
            )
    return samples


def test_approved_leave_and_leakage_exclusion() -> None:
    cutoff = datetime(2025, 3, 1, tzinfo=timezone.utc)
    snap = StudentAcademicSnapshot(
        student_token="stu-leak",
        institution_token="inst-1",
        attendance_records=[
            AttendanceRecord(timestamp=cutoff - timedelta(days=5), status="present"),
            AttendanceRecord(timestamp=cutoff - timedelta(days=4), status="approved_leave"),
            AttendanceRecord(timestamp=cutoff - timedelta(days=3), status="approved_leave"),
        ],
        assessment_records=[
            AssessmentRecord(timestamp=cutoff - timedelta(days=2), score=70.0, max_score=100.0),
            AssessmentRecord(timestamp=cutoff + timedelta(days=2), score=10.0, max_score=100.0),
        ],
    )
    feats, _ = extract_features_from_snapshot(snap, cutoff_at=cutoff)
    assert feats["historical_attendance_pct"] == 100.0
    assert feats["approved_leave_rate"] == pytest.approx(2 / 3)
    assert feats["prev_assessment_latest"] == 70.0


def test_insufficient_data_returns_explicit_status(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "artifacts_dir", tmp_path)
    small_samples = _build_fixture_samples(n_students=4, per_student=2)
    res = run_training_pipeline("inst-small", small_samples, 30, 50.0)
    assert res["overall_status"] == "insufficient_data"
    assert res["tasks"]["future_assessment_score"]["status"] == "insufficient_data"


def test_training_prediction_explainability_and_what_if(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "artifacts_dir", tmp_path)
    samples = _build_fixture_samples(n_students=22, per_student=4)
    train_res = run_training_pipeline("inst-test", samples, 30, 60.0)
    assert train_res["overall_status"] == "completed"
    assert train_res["tasks"]["future_assessment_score"]["status"] == "trained"
    assert train_res["tasks"]["academic_risk_probability"]["status"] == "trained"

    probe_snap = samples[0].snapshot
    preds = predict_for_student("inst-test", probe_snap, forecast_horizon_days=30, as_of=samples[0].cutoff_at)
    targets = {p.prediction_target for p in preds}
    assert "future_assessment_score" in targets
    assert "academic_risk_probability" in targets
    for p in preds:
        assert p.data_sufficiency_status == "sufficient"
        assert p.is_prediction is True

    wif = run_what_if_simulation(
        "inst-test",
        probe_snap,
        WhatIfScenario(target_attendance_pct=92.0, target_assignment_completion_rate=0.95, assessment_score_delta=10.0),
        as_of=samples[0].cutoff_at,
    )
    assert wif.data_sufficiency_status == "sufficient"
    assert "not a guaranteed or causal outcome" in wif.disclaimer