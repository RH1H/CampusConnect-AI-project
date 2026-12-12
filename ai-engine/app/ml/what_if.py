from datetime import datetime
import numpy as np
from app.ml.features import extract_features_from_snapshot, snapshots_to_dataframe
from app.ml.predictor import load_latest_artifact
from app.schemas import StudentAcademicSnapshot, WhatIfResponse, WhatIfScenario


def run_what_if_simulation(
    institution_token: str,
    snapshot: StudentAcademicSnapshot,
    scenario: WhatIfScenario,
    as_of: datetime | None = None,
) -> WhatIfResponse:
    score_art = load_latest_artifact(institution_token, "future_assessment_score")
    risk_art = load_latest_artifact(institution_token, "academic_risk_probability")

    if score_art is None and risk_art is None:
        return WhatIfResponse(
            institution_token=institution_token,
            student_token=snapshot.student_token,
            data_sufficiency_status="insufficient_data",
            modified_features={},
        )

    base_feats, _ = extract_features_from_snapshot(snapshot, cutoff_at=as_of)
    scen_feats = dict(base_feats)
    modified: dict[str, dict[str, float | None]] = {}

    if scenario.target_attendance_pct is not None:
        old_att = base_feats.get("historical_attendance_pct")
        scen_feats["historical_attendance_pct"] = scenario.target_attendance_pct
        scen_feats["recent_attendance_pct"] = scenario.target_attendance_pct
        if old_att is not None and not np.isnan(old_att):
            scen_feats["attendance_trend_delta"] = scenario.target_attendance_pct - old_att
        modified["historical_attendance_pct"] = {
            "baseline": None if old_att is None or np.isnan(old_att) else round(float(old_att), 2),
            "scenario": round(scenario.target_attendance_pct, 2),
        }

    if scenario.target_assignment_completion_rate is not None:
        old_asg = base_feats.get("assignment_completion_rate")
        scen_feats["assignment_completion_rate"] = scenario.target_assignment_completion_rate
        modified["assignment_completion_rate"] = {
            "baseline": None if old_asg is None or np.isnan(old_asg) else round(float(old_asg), 3),
            "scenario": round(scenario.target_assignment_completion_rate, 3),
        }

    if scenario.target_late_submission_rate is not None:
        old_late = base_feats.get("late_submission_rate")
        scen_feats["late_submission_rate"] = scenario.target_late_submission_rate
        modified["late_submission_rate"] = {
            "baseline": None if old_late is None or np.isnan(old_late) else round(float(old_late), 3),
            "scenario": round(scenario.target_late_submission_rate, 3),
        }

    if scenario.assessment_score_delta is not None:
        for key in ("prev_assessment_recent_mean", "prev_assessment_latest", "subject_avg_marks"):
            val = base_feats.get(key)
            if val is not None and not np.isnan(val):
                scen_feats[key] = float(np.clip(val + scenario.assessment_score_delta, 0.0, 100.0))
        old_rec = base_feats.get("prev_assessment_recent_mean")
        modified["prev_assessment_recent_mean"] = {
            "baseline": None if old_rec is None or np.isnan(old_rec) else round(float(old_rec), 2),
            "scenario": round(float(scen_feats["prev_assessment_recent_mean"]), 2)
            if not np.isnan(scen_feats["prev_assessment_recent_mean"])
            else None,
        }

    X_base = snapshots_to_dataframe([base_feats])
    X_scen = snapshots_to_dataframe([scen_feats])

    base_score = scen_score = score_delta = None
    version = None
    if score_art is not None:
        base_score = round(float(np.clip(score_art["pipeline"].predict(X_base)[0], 0.0, 100.0)), 2)
        scen_score = round(float(np.clip(score_art["pipeline"].predict(X_scen)[0], 0.0, 100.0)), 2)
        score_delta = round(scen_score - base_score, 2)
        version = score_art["version"]

    base_prob = scen_prob = prob_delta = None
    is_cal = False
    if risk_art is not None:
        base_prob = round(float(np.clip(risk_art["pipeline"].predict_proba(X_base)[0, 1], 0.0, 1.0)), 4)
        scen_prob = round(float(np.clip(risk_art["pipeline"].predict_proba(X_scen)[0, 1], 0.0, 1.0)), 4)
        prob_delta = round(scen_prob - base_prob, 4)
        is_cal = bool(risk_art.get("is_calibrated", False))
        version = version or risk_art["version"]

    return WhatIfResponse(
        institution_token=institution_token,
        student_token=snapshot.student_token,
        data_sufficiency_status="sufficient",
        model_version=version,
        baseline_predicted_score=base_score,
        scenario_predicted_score=scen_score,
        score_delta=score_delta,
        baseline_risk_probability=base_prob,
        scenario_risk_probability=scen_prob,
        risk_probability_delta=prob_delta,
        is_probability_calibrated=is_cal,
        modified_features=modified,
    )