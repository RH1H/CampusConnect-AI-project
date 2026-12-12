from datetime import datetime, timezone
import json
from pathlib import Path
from typing import Any
import joblib
import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.dummy import DummyClassifier, DummyRegressor
from sklearn.ensemble import (
    GradientBoostingClassifier,
    GradientBoostingRegressor,
    RandomForestClassifier,
    RandomForestRegressor,
)
from sklearn.frozen import FrozenEstimator
from sklearn.impute import SimpleImputer
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LinearRegression, LogisticRegression, Ridge
from sklearn.metrics import (
    accuracy_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    mean_absolute_error,
    precision_score,
    r2_score,
    recall_score,
    roc_auc_score,
    root_mean_squared_error,
)
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from app.config import settings
from app.ml.features import (
    FEATURE_COLUMNS,
    FEATURE_LABELS,
    extract_features_from_snapshot,
    snapshots_to_dataframe,
)
from app.schemas import ChronologicalTrainingSample


def _build_preprocessor() -> Pipeline:
    return Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
        ]
    )


def _chronological_split(
    df: pd.DataFrame,
    train_frac: float = 0.65,
    cal_frac: float = 0.15,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Chronological split preserving time order without future leakage."""
    n = len(df)
    train_end = max(1, int(n * train_frac))
    cal_end = max(train_end + 1, int(n * (train_frac + cal_frac)))
    cal_end = min(cal_end, n - 1)
    idx = np.arange(n)
    return idx[:train_end], idx[train_end:cal_end], idx[cal_end:]


def _group_cv_score_regressor(
    pipe: Pipeline,
    X: pd.DataFrame,
    y: np.ndarray,
    groups: np.ndarray,
) -> float:
    unique_groups = np.unique(groups)
    n_splits = min(3, len(unique_groups))
    if n_splits < 2:
        pipe.fit(X, y)
        preds = pipe.predict(X)
        return float(root_mean_squared_error(y, preds))

    gkf = GroupKFold(n_splits=n_splits)
    rmses: list[float] = []
    for tr_idx, va_idx in gkf.split(X, y, groups=groups):
        pipe.fit(X.iloc[tr_idx], y[tr_idx])
        preds = pipe.predict(X.iloc[va_idx])
        rmses.append(float(root_mean_squared_error(y[va_idx], preds)))
    return float(np.mean(rmses))


def _group_cv_score_classifier(
    pipe: Pipeline,
    X: pd.DataFrame,
    y: np.ndarray,
    groups: np.ndarray,
) -> float:
    unique_groups = np.unique(groups)
    n_splits = min(3, len(unique_groups))
    if n_splits < 2:
        pipe.fit(X, y)
        probs = pipe.predict_proba(X)[:, 1]
        return float(f1_score(y, (probs >= 0.5).astype(int), zero_division=0))

    gkf = GroupKFold(n_splits=n_splits)
    scores: list[float] = []
    for tr_idx, va_idx in gkf.split(X, y, groups=groups):
        if len(np.unique(y[tr_idx])) < 2:
            continue
        pipe.fit(X.iloc[tr_idx], y[tr_idx])
        probs = pipe.predict_proba(X.iloc[va_idx])[:, 1]
        if len(np.unique(y[va_idx])) == 2:
            scores.append(float(roc_auc_score(y[va_idx], probs)))
        else:
            scores.append(float(f1_score(y[va_idx], (probs >= 0.5).astype(int), zero_division=0)))
    return float(np.mean(scores)) if scores else 0.0


def _compute_global_importance(
    model: Any,
    X_test: pd.DataFrame,
    y_test: np.ndarray,
    scoring: str,
) -> list[dict[str, Any]]:
    if len(X_test) < 5:
        return []
    perm = permutation_importance(
        model,
        X_test,
        y_test,
        n_repeats=5,
        random_state=42,
        scoring=scoring,
    )
    items = []
    for i, col in enumerate(FEATURE_COLUMNS):
        items.append(
            {
                "feature": col,
                "label": FEATURE_LABELS.get(col, col),
                "importance_mean": round(float(perm.importances_mean[i]), 5),
                "importance_std": round(float(perm.importances_std[i]), 5),
            }
        )
    items.sort(key=lambda x: abs(x["importance_mean"]), reverse=True)
    return items[:10]


def _train_regression_task(
    task_name: str,
    X: pd.DataFrame,
    y: np.ndarray,
    groups: np.ndarray,
    timestamps: pd.Series,
    min_samples: int,
) -> dict[str, Any]:
    if len(X) < min_samples or len(np.unique(groups)) < settings.min_unique_students:
        return {
            "status": "insufficient_data",
            "task": task_name,
            "sample_count": int(len(X)),
            "unique_students": int(len(np.unique(groups))),
            "reason": (
                f"Requires at least {min_samples} samples and "
                f"{settings.min_unique_students} unique students."
            ),
        }

    tr_idx, val_idx, te_idx = _chronological_split(X)
    train_val_idx = np.concatenate([tr_idx, val_idx])
    X_tv, y_tv, g_tv = X.iloc[train_val_idx], y[train_val_idx], groups[train_val_idx]
    X_test, y_test = X.iloc[te_idx], y[te_idx]

    # Simple baseline
    baseline = Pipeline([("prep", _build_preprocessor()), ("model", DummyRegressor(strategy="mean"))])
    baseline.fit(X_tv, y_tv)
    base_pred = baseline.predict(X_test)
    baseline_metrics = {
        "mae": round(float(mean_absolute_error(y_test, base_pred)), 4),
        "rmse": round(float(root_mean_squared_error(y_test, base_pred)), 4),
        "r2": round(float(r2_score(y_test, base_pred)), 4) if len(y_test) > 1 else 0.0,
    }

    candidates: list[tuple[str, Any]] = [
        ("linear_regression", LinearRegression()),
        ("ridge_alpha_1", Ridge(alpha=1.0, random_state=42)),
        ("ridge_alpha_10", Ridge(alpha=10.0, random_state=42)),
        (
            "random_forest_regressor",
            RandomForestRegressor(n_estimators=120, max_depth=6, min_samples_leaf=3, random_state=42),
        ),
        (
            "gradient_boosting_regressor",
            GradientBoostingRegressor(n_estimators=100, max_depth=3, learning_rate=0.05, random_state=42),
        ),
    ]

    comparisons: list[dict[str, Any]] = []
    best_name = ""
    best_pipe: Pipeline | None = None
    best_cv_rmse = float("inf")

    for name, est in candidates:
        pipe = Pipeline([("prep", _build_preprocessor()), ("model", est)])
        cv_rmse = _group_cv_score_regressor(pipe, X_tv, y_tv, g_tv)
        pipe.fit(X_tv, y_tv)
        test_pred = pipe.predict(X_test)
        metrics = {
            "model_name": name,
            "cv_rmse": round(cv_rmse, 4),
            "test_mae": round(float(mean_absolute_error(y_test, test_pred)), 4),
            "test_rmse": round(float(root_mean_squared_error(y_test, test_pred)), 4),
            "test_r2": round(float(r2_score(y_test, test_pred)), 4) if len(y_test) > 1 else 0.0,
        }
        comparisons.append(metrics)
        if cv_rmse < best_cv_rmse:
            best_cv_rmse = cv_rmse
            best_name = name
            best_pipe = pipe

    assert best_pipe is not None
    best_test_pred = best_pipe.predict(X_test)
    residuals = y_test - best_test_pred
    residual_std = float(np.std(residuals)) if len(residuals) > 1 else 0.0
    beats_baseline = float(root_mean_squared_error(y_test, best_test_pred)) < baseline_metrics["rmse"]

    global_imp = _compute_global_importance(
        best_pipe, X_test, y_test, scoring="neg_root_mean_squared_error"
    )

    return {
        "status": "trained",
        "task": task_name,
        "selected_model": best_name,
        "pipeline": best_pipe,
        "residual_std": round(residual_std, 4),
        "beats_baseline": beats_baseline,
        "baseline_metrics": baseline_metrics,
        "candidate_comparisons": comparisons,
        "selected_test_metrics": {
            "mae": round(float(mean_absolute_error(y_test, best_test_pred)), 4),
            "rmse": round(float(root_mean_squared_error(y_test, best_test_pred)), 4),
            "r2": round(float(r2_score(y_test, best_test_pred)), 4) if len(y_test) > 1 else 0.0,
        },
        "global_feature_importance": global_imp,
        "dataset_summary": {
            "total_samples": int(len(X)),
            "train_val_samples": int(len(X_tv)),
            "test_samples": int(len(X_test)),
            "unique_students": int(len(np.unique(groups))),
            "earliest_cutoff": str(timestamps.iloc[0]),
            "latest_cutoff": str(timestamps.iloc[-1]),
        },
    }


def _train_classification_task(
    task_name: str,
    X: pd.DataFrame,
    y: np.ndarray,
    groups: np.ndarray,
    timestamps: pd.Series,
    min_samples: int,
) -> dict[str, Any]:
    unique_classes, counts = np.unique(y, return_counts=True)
    if (
        len(X) < min_samples
        or len(np.unique(groups)) < settings.min_unique_students
        or len(unique_classes) < 2
        or int(np.min(counts)) < settings.min_class_examples
    ):
        return {
            "status": "insufficient_data",
            "task": task_name,
            "sample_count": int(len(X)),
            "unique_students": int(len(np.unique(groups))),
            "class_distribution": {str(int(k)): int(v) for k, v in zip(unique_classes, counts)},
            "reason": (
                f"Requires >= {min_samples} samples, >= {settings.min_unique_students} students, "
                f"and >= {settings.min_class_examples} examples per class."
            ),
        }

    tr_idx, cal_idx, te_idx = _chronological_split(X)
    X_tr, y_tr, g_tr = X.iloc[tr_idx], y[tr_idx], groups[tr_idx]
    X_cal, y_cal = X.iloc[cal_idx], y[cal_idx]
    X_test, y_test = X.iloc[te_idx], y[te_idx]

    if len(np.unique(y_tr)) < 2:
        return {
            "status": "insufficient_data",
            "task": task_name,
            "reason": "Chronological training split contains only one class.",
        }

    # Baseline
    baseline = Pipeline([("prep", _build_preprocessor()), ("model", DummyClassifier(strategy="most_frequent"))])
    baseline.fit(X_tr, y_tr)
    base_pred = baseline.predict(X_test)
    baseline_metrics = {
        "accuracy": round(float(accuracy_score(y_test, base_pred)), 4),
        "f1": round(float(f1_score(y_test, base_pred, zero_division=0)), 4),
    }

    candidates: list[tuple[str, Any]] = [
        ("logistic_regression_c1", LogisticRegression(C=1.0, max_iter=1000, class_weight="balanced", random_state=42)),
        ("logistic_regression_c01", LogisticRegression(C=0.1, max_iter=1000, class_weight="balanced", random_state=42)),
        (
            "random_forest_classifier",
            RandomForestClassifier(
                n_estimators=120, max_depth=6, min_samples_leaf=3, class_weight="balanced", random_state=42
            ),
        ),
        (
            "gradient_boosting_classifier",
            GradientBoostingClassifier(n_estimators=100, max_depth=3, learning_rate=0.05, random_state=42),
        ),
    ]

    comparisons: list[dict[str, Any]] = []
    best_name = ""
    best_raw_pipe: Pipeline | None = None
    best_cv_score = -1.0

    for name, est in candidates:
        pipe = Pipeline([("prep", _build_preprocessor()), ("model", est)])
        cv_score = _group_cv_score_classifier(pipe, X_tr, y_tr, g_tr)
        pipe.fit(X_tr, y_tr)
        probs = pipe.predict_proba(X_test)[:, 1]
        preds = (probs >= 0.5).astype(int)
        roc_val = float(roc_auc_score(y_test, probs)) if len(np.unique(y_test)) == 2 else None
        comparisons.append(
            {
                "model_name": name,
                "cv_score": round(cv_score, 4),
                "test_accuracy": round(float(accuracy_score(y_test, preds)), 4),
                "test_precision": round(float(precision_score(y_test, preds, zero_division=0)), 4),
                "test_recall": round(float(recall_score(y_test, preds, zero_division=0)), 4),
                "test_f1": round(float(f1_score(y_test, preds, zero_division=0)), 4),
                "test_roc_auc": round(roc_val, 4) if roc_val is not None else None,
            }
        )
        if cv_score > best_cv_score:
            best_cv_score = cv_score
            best_name = name
            best_raw_pipe = pipe

    assert best_raw_pipe is not None

    # Probability calibration on disjoint chronological calibration slice if valid
    is_calibrated = False
    serving_model: Any = best_raw_pipe
    if len(X_cal) >= 20 and len(np.unique(y_cal)) == 2:
        method = "isotonic" if len(X_cal) >= 200 else "sigmoid"
        cal = CalibratedClassifierCV(estimator=FrozenEstimator(best_raw_pipe), method=method)
        cal.fit(X_cal, y_cal)
        serving_model = cal
        is_calibrated = True

    test_probs = serving_model.predict_proba(X_test)[:, 1]
    test_preds = (test_probs >= 0.5).astype(int)
    cm = confusion_matrix(y_test, test_preds, labels=[0, 1]).tolist()
    roc_auc = float(roc_auc_score(y_test, test_probs)) if len(np.unique(y_test)) == 2 else None
    brier = float(brier_score_loss(y_test, test_probs)) if len(np.unique(y_test)) == 2 else None

    scoring = "neg_brier_score" if len(np.unique(y_test)) == 2 else "f1"
    global_imp = _compute_global_importance(serving_model, X_test, y_test, scoring=scoring)

    return {
        "status": "trained",
        "task": task_name,
        "selected_model": best_name,
        "is_calibrated": is_calibrated,
        "pipeline": serving_model,
        "raw_pipeline": best_raw_pipe,
        "beats_baseline": float(f1_score(y_test, test_preds, zero_division=0)) >= baseline_metrics["f1"],
        "baseline_metrics": baseline_metrics,
        "candidate_comparisons": comparisons,
        "selected_test_metrics": {
            "accuracy": round(float(accuracy_score(y_test, test_preds)), 4),
            "precision": round(float(precision_score(y_test, test_preds, zero_division=0)), 4),
            "recall": round(float(recall_score(y_test, test_preds, zero_division=0)), 4),
            "f1": round(float(f1_score(y_test, test_preds, zero_division=0)), 4),
            "roc_auc": round(roc_auc, 4) if roc_auc is not None else None,
            "brier_score": round(brier, 4) if brier is not None else None,
            "confusion_matrix": cm,
        },
        "global_feature_importance": global_imp,
        "dataset_summary": {
            "total_samples": int(len(X)),
            "train_samples": int(len(X_tr)),
            "calibration_samples": int(len(X_cal)),
            "test_samples": int(len(X_test)),
            "unique_students": int(len(np.unique(groups))),
            "earliest_cutoff": str(timestamps.iloc[0]),
            "latest_cutoff": str(timestamps.iloc[-1]),
        },
    }


def _save_task_artifact(
    institution_token: str,
    version: str,
    task_result: dict[str, Any],
) -> dict[str, Any]:
    task = task_result["task"]
    inst_dir = settings.artifacts_dir / institution_token / task / version
    inst_dir.mkdir(parents=True, exist_ok=True)

    artifact_payload = {
        "pipeline": task_result["pipeline"],
        "raw_pipeline": task_result.get("raw_pipeline", task_result["pipeline"]),
        "selected_model": task_result["selected_model"],
        "residual_std": task_result.get("residual_std"),
        "is_calibrated": task_result.get("is_calibrated", False),
        "global_feature_importance": task_result.get("global_feature_importance", []),
        "feature_columns": FEATURE_COLUMNS,
        "version": version,
    }
    model_path = inst_dir / "model.joblib"
    joblib.dump(artifact_payload, model_path)

    metadata = {
        k: v
        for k, v in task_result.items()
        if k not in ("pipeline", "raw_pipeline")
    }
    metadata["version"] = version
    metadata["artifact_path"] = str(model_path)
    metadata["trained_at"] = datetime.now(timezone.utc).isoformat()

    (inst_dir / "metadata.json").write_text(json.dumps(metadata, indent=2), encoding="utf-8")

    # Update active pointer for this institution & task
    latest_ptr = settings.artifacts_dir / institution_token / task / "latest.json"
    latest_ptr.write_text(json.dumps({"version": version, "metadata": metadata}, indent=2), encoding="utf-8")
    return metadata


def run_training_pipeline(
    institution_token: str,
    samples: list[ChronologicalTrainingSample],
    forecast_horizon_days: int,
    risk_score_threshold: float,
) -> dict[str, Any]:
    """Build chronological dataset, train & evaluate all tasks, persist winning artifacts."""
    if not samples:
        return {
            "overall_status": "insufficient_data",
            "reason": "No historical chronological samples provided.",
            "tasks": {},
        }

    # Sort strictly chronologically by cutoff_at
    ordered = sorted(samples, key=lambda s: s.cutoff_at)

    rows: list[dict[str, float]] = []
    meta_rows: list[dict[str, Any]] = []
    for s in ordered:
        feats, _ = extract_features_from_snapshot(
            s.snapshot, cutoff_at=s.cutoff_at, subject_token=s.subject_token
        )
        rows.append(feats)
        inferred_risk = s.target_is_at_risk
        if inferred_risk is None and s.target_next_score is not None:
            inferred_risk = int(s.target_next_score < risk_score_threshold)
        meta_rows.append(
            {
                "student_token": s.student_token,
                "subject_token": s.subject_token,
                "cutoff_at": s.cutoff_at,
                "target_next_score": s.target_next_score,
                "target_next_attendance_pct": s.target_next_attendance_pct,
                "target_is_at_risk": inferred_risk,
            }
        )

    X_all = snapshots_to_dataframe(rows)
    meta_df = pd.DataFrame(meta_rows)

    version = datetime.now(timezone.utc).strftime("v%Y%m%d%H%M%S")
    tasks_summary: dict[str, Any] = {}

    # 1. Future Assessment Score (Regression)
    score_mask = meta_df["target_next_score"].notna().values
    reg_res = _train_regression_task(
        task_name="future_assessment_score",
        X=X_all.loc[score_mask].reset_index(drop=True),
        y=meta_df.loc[score_mask, "target_next_score"].to_numpy(dtype=float),
        groups=meta_df.loc[score_mask, "student_token"].to_numpy(),
        timestamps=meta_df.loc[score_mask, "cutoff_at"].reset_index(drop=True),
        min_samples=settings.min_samples_regression,
    )
    if reg_res["status"] == "trained":
        tasks_summary["future_assessment_score"] = _save_task_artifact(institution_token, version, reg_res)
    else:
        tasks_summary["future_assessment_score"] = reg_res

    # 2. Academic Risk Probability (Classification)
    risk_mask = meta_df["target_is_at_risk"].notna().values
    clf_res = _train_classification_task(
        task_name="academic_risk_probability",
        X=X_all.loc[risk_mask].reset_index(drop=True),
        y=meta_df.loc[risk_mask, "target_is_at_risk"].to_numpy(dtype=int),
        groups=meta_df.loc[risk_mask, "student_token"].to_numpy(),
        timestamps=meta_df.loc[risk_mask, "cutoff_at"].reset_index(drop=True),
        min_samples=settings.min_samples_classification,
    )
    if clf_res["status"] == "trained":
        tasks_summary["academic_risk_probability"] = _save_task_artifact(institution_token, version, clf_res)
    else:
        tasks_summary["academic_risk_probability"] = clf_res

    # 3. Subject-Specific Risk (Classification only on subject-tagged samples)
    subj_mask = (meta_df["target_is_at_risk"].notna() & meta_df["subject_token"].notna()).values
    subj_res = _train_classification_task(
        task_name="subject_risk_probability",
        X=X_all.loc[subj_mask].reset_index(drop=True),
        y=meta_df.loc[subj_mask, "target_is_at_risk"].to_numpy(dtype=int),
        groups=meta_df.loc[subj_mask, "student_token"].to_numpy(),
        timestamps=meta_df.loc[subj_mask, "cutoff_at"].reset_index(drop=True),
        min_samples=settings.min_samples_classification,
    )
    if subj_res["status"] == "trained":
        tasks_summary["subject_risk_probability"] = _save_task_artifact(institution_token, version, subj_res)
    else:
        tasks_summary["subject_risk_probability"] = subj_res

    # 4. Attendance Forecast (Separate longitudinal regression task if data permits)
    att_mask = meta_df["target_next_attendance_pct"].notna().values
    att_res = _train_regression_task(
        task_name="attendance_forecast",
        X=X_all.loc[att_mask].reset_index(drop=True),
        y=meta_df.loc[att_mask, "target_next_attendance_pct"].to_numpy(dtype=float),
        groups=meta_df.loc[att_mask, "student_token"].to_numpy(),
        timestamps=meta_df.loc[att_mask, "cutoff_at"].reset_index(drop=True),
        min_samples=settings.min_samples_regression,
    )
    if att_res["status"] == "trained":
        tasks_summary["attendance_forecast"] = _save_task_artifact(institution_token, version, att_res)
    else:
        tasks_summary["attendance_forecast"] = att_res

    any_trained = any(t.get("status") == "trained" for t in tasks_summary.values())
    return {
        "overall_status": "completed" if any_trained else "insufficient_data",
        "model_version": version if any_trained else None,
        "forecast_horizon_days": forecast_horizon_days,
        "feature_definitions": FEATURE_LABELS,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "tasks": tasks_summary,
    }