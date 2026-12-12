from datetime import datetime, timezone
import json
from typing import Any
import joblib
import numpy as np
from app.config import settings
from app.ml.explainer import explain_individual_prediction
from app.ml.features import extract_features_from_snapshot, snapshots_to_dataframe
from app.schemas import (
    PredictionItem,
    RiskCategory,
    StudentAcademicSnapshot,
    UncertaintyInfo,
)


def load_latest_artifact(institution_token: str, task: str) -> dict[str, Any] | None:
    ptr = settings.artifacts_dir / institution_token / task / "latest.json"
    if not ptr.exists():
        return None
    meta = json.loads(ptr.read_text(encoding="utf-8"))
    model_path = meta["metadata"]["artifact_path"]
    artifact = joblib.load(model_path)
    artifact["metadata"] = meta["metadata"]
    return artifact


def _map_risk_category(prob: float | None, score: float | None) -> RiskCategory:
    if prob is not None:
        if prob >= 0.70:
            return "high"
        if prob >= 0.40:
            return "moderate"
        return "low"
    if score is not None:
        if score < 50.0:
            return "high"
        if score < 65.0:
            return "moderate"
        return "low"
    return "insufficient_data"


def _rule_based_fallback_item(
    snapshot: StudentAcademicSnapshot,
    target: str,
    forecast_horizon_days: int,
    current_observed: float | None,
    subject_token: str | None = None,
) -> PredictionItem:
    now = datetime.now(timezone.utc)
    if snapshot.rule_based_risk_category is not None:
        return PredictionItem(
            student_token=snapshot.student_token,
            subject_token=subject_token,
            prediction_target=target,  # type: ignore[arg-type]
            forecast_horizon=f"{forecast_horizon_days}d",
            is_prediction=False,
            predicted_value=None,
            current_observed_value=current_observed,
            risk_probability=None,
            is_probability_calibrated=False,
            risk_category=snapshot.rule_based_risk_category,
            contributing_factors=[],
            global_feature_importance=[],
            uncertainty=UncertaintyInfo(
                supported=False,
                note="ML model unavailable or insufficient training data; displaying rule-based risk fallback.",
            ),
            model_version=None,
            prediction_timestamp=now,
            data_sufficiency_status="fallback_rule_based",
            notes=["Clearly labeled fallback from rule-based risk assessment; no ML forecast generated."],
        )

    return PredictionItem(
        student_token=snapshot.student_token,
        subject_token=subject_token,
        prediction_target=target,  # type: ignore[arg-type]
        forecast_horizon=f"{forecast_horizon_days}d",
        is_prediction=False,
        predicted_value=None,
        current_observed_value=current_observed,
        risk_probability=None,
        is_probability_calibrated=False,
        risk_category="insufficient_data",
        contributing_factors=[],
        global_feature_importance=[],
        uncertainty=UncertaintyInfo(
            supported=False,
            note="Insufficient historical data to produce ML forecast.",
        ),
        model_version=None,
        prediction_timestamp=now,
        data_sufficiency_status="insufficient_data",
        notes=["Insufficient historical records; prediction withheld."],
    )


def predict_for_student(
    institution_token: str,
    snapshot: StudentAcademicSnapshot,
    forecast_horizon_days: int = 30,
    as_of: datetime | None = None,
    include_subject_predictions: bool = True,
    include_attendance_forecast: bool = True,
) -> list[PredictionItem]:
    now = datetime.now(timezone.utc)
    horizon_str = f"{forecast_horizon_days}d"
    feats, diag = extract_features_from_snapshot(snapshot, cutoff_at=as_of)
    X_row = snapshots_to_dataframe([feats])
    results: list[PredictionItem] = []

    if not diag["has_assessments"] and not diag["has_attendance"]:
        return [
            _rule_based_fallback_item(
                snapshot, "future_assessment_score", forecast_horizon_days, None
            )
        ]

    # 1. Future Assessment Score & Trend
    score_art = load_latest_artifact(institution_token, "future_assessment_score")
    if score_art is not None:
        pred_score = float(np.clip(score_art["pipeline"].predict(X_row)[0], 0.0, 100.0))
        res_std = score_art.get("residual_std")
        unc = (
            UncertaintyInfo(
                supported=True,
                method="validation_residual_1sigma",
                lower_bound=round(max(0.0, pred_score - res_std), 2),
                upper_bound=round(min(100.0, pred_score + res_std), 2),
                std_estimate=round(float(res_std), 2),
                note="Approximate +/-1 validation residual standard deviation interval.",
            )
            if res_std is not None
            else UncertaintyInfo(supported=False, note="Residual interval unavailable.")
        )
        factors = explain_individual_prediction(score_art["raw_pipeline"], X_row, is_risk_model=False)
        results.append(
            PredictionItem(
                student_token=snapshot.student_token,
                subject_token=snapshot.subject_token,
                prediction_target="future_assessment_score",
                forecast_horizon=horizon_str,
                is_prediction=True,
                predicted_value=round(pred_score, 2),
                current_observed_value=(
                    round(diag["current_observed_score"], 2)
                    if diag["current_observed_score"] is not None
                    else None
                ),
                risk_probability=None,
                is_probability_calibrated=False,
                risk_category=_map_risk_category(None, pred_score),
                contributing_factors=factors,
                global_feature_importance=score_art.get("global_feature_importance", []),
                uncertainty=unc,
                model_version=score_art["version"],
                prediction_timestamp=now,
                data_sufficiency_status="sufficient",
            )
        )
        if diag["current_observed_score"] is not None:
            trend_delta = pred_score - float(diag["current_observed_score"])
            results.append(
                PredictionItem(
                    student_token=snapshot.student_token,
                    subject_token=snapshot.subject_token,
                    prediction_target="future_performance_trend",
                    forecast_horizon=horizon_str,
                    is_prediction=True,
                    predicted_value=round(trend_delta, 2),
                    current_observed_value=round(float(diag["current_observed_score"]), 2),
                    risk_probability=None,
                    is_probability_calibrated=False,
                    risk_category=_map_risk_category(None, pred_score),
                    contributing_factors=factors,
                    global_feature_importance=score_art.get("global_feature_importance", []),
                    uncertainty=unc,
                    model_version=score_art["version"],
                    prediction_timestamp=now,
                    data_sufficiency_status="sufficient",
                    notes=["Predicted delta relative to recent observed average score."],
                )
            )
    else:
        results.append(
            _rule_based_fallback_item(
                snapshot, "future_assessment_score", forecast_horizon_days, diag["current_observed_score"]
            )
        )

    # 2. Academic Risk Probability
    risk_art = load_latest_artifact(institution_token, "academic_risk_probability")
    if risk_art is not None:
        prob = float(np.clip(risk_art["pipeline"].predict_proba(X_row)[0, 1], 0.0, 1.0))
        is_cal = bool(risk_art.get("is_calibrated", False))
        factors = explain_individual_prediction(risk_art["raw_pipeline"], X_row, is_risk_model=True)
        notes = []
        if not is_cal:
            notes.append("Un-calibrated classifier score; do not interpret as an exact probability percentage.")
        results.append(
            PredictionItem(
                student_token=snapshot.student_token,
                subject_token=snapshot.subject_token,
                prediction_target="academic_risk_probability",
                forecast_horizon=horizon_str,
                is_prediction=True,
                predicted_value=round(prob, 4),
                current_observed_value=diag["current_observed_score"],
                risk_probability=round(prob, 4),
                is_probability_calibrated=is_cal,
                risk_category=_map_risk_category(prob, None),
                contributing_factors=factors,
                global_feature_importance=risk_art.get("global_feature_importance", []),
                uncertainty=UncertaintyInfo(
                    supported=False,
                    note="Calibrated risk probability returned." if is_cal else "Uncalibrated model score.",
                ),
                model_version=risk_art["version"],
                prediction_timestamp=now,
                data_sufficiency_status="sufficient",
                notes=notes,
            )
        )
    else:
        results.append(
            _rule_based_fallback_item(
                snapshot, "academic_risk_probability", forecast_horizon_days, diag["current_observed_score"]
            )
        )

    # 3. Subject-specific risk predictions (for each distinct subject in snapshot)
    if include_subject_predictions:
        subj_art = load_latest_artifact(institution_token, "subject_risk_probability")
        subjects = sorted(
            {
                r.subject_token
                for r in snapshot.assessment_records
                if r.subject_token is not None
            }
        )
        if subj_art is not None and subjects:
            for subj in subjects:
                s_feats, s_diag = extract_features_from_snapshot(snapshot, cutoff_at=as_of, subject_token=subj)
                s_row = snapshots_to_dataframe([s_feats])
                s_prob = float(np.clip(subj_art["pipeline"].predict_proba(s_row)[0, 1], 0.0, 1.0))
                s_cal = bool(subj_art.get("is_calibrated", False))
                results.append(
                    PredictionItem(
                        student_token=snapshot.student_token,
                        subject_token=subj,
                        prediction_target="subject_risk_probability",
                        forecast_horizon=horizon_str,
                        is_prediction=True,
                        predicted_value=round(s_prob, 4),
                        current_observed_value=round(s_feats["subject_avg_marks"], 2)
                        if not np.isnan(s_feats["subject_avg_marks"])
                        else None,
                        risk_probability=round(s_prob, 4),
                        is_probability_calibrated=s_cal,
                        risk_category=_map_risk_category(s_prob, None),
                        contributing_factors=explain_individual_prediction(
                            subj_art["raw_pipeline"], s_row, is_risk_model=True
                        ),
                        global_feature_importance=subj_art.get("global_feature_importance", []),
                        uncertainty=UncertaintyInfo(
                            supported=False,
                            note="Subject-level risk estimate.",
                        ),
                        model_version=subj_art["version"],
                        prediction_timestamp=now,
                        data_sufficiency_status="sufficient",
                    )
                )

    # 4. Attendance Forecast (only if trained model exists and attendance exists)
    if include_attendance_forecast and diag["has_attendance"]:
        att_art = load_latest_artifact(institution_token, "attendance_forecast")
        if att_art is not None:
            pred_att = float(np.clip(att_art["pipeline"].predict(X_row)[0], 0.0, 100.0))
            results.append(
                PredictionItem(
                    student_token=snapshot.student_token,
                    subject_token=snapshot.subject_token,
                    prediction_target="attendance_forecast",
                    forecast_horizon=horizon_str,
                    is_prediction=True,
                    predicted_value=round(pred_att, 2),
                    current_observed_value=(
                        round(diag["current_observed_attendance"], 2)
                        if diag["current_observed_attendance"] is not None
                        else None
                    ),
                    risk_probability=None,
                    is_probability_calibrated=False,
                    risk_category="high" if pred_att < 75.0 else ("moderate" if pred_att < 82.0 else "low"),
                    contributing_factors=explain_individual_prediction(
                        att_art["raw_pipeline"], X_row, is_risk_model=False
                    ),
                    global_feature_importance=att_art.get("global_feature_importance", []),
                    uncertainty=UncertaintyInfo(supported=False, note="Point forecast from longitudinal attendance model."),
                    model_version=att_art["version"],
                    prediction_timestamp=now,
                    data_sufficiency_status="sufficient",
                )
            )

    return results