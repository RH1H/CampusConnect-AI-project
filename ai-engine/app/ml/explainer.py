from typing import Any
import numpy as np
import pandas as pd
from sklearn.pipeline import Pipeline
from app.ml.features import FEATURE_COLUMNS, FEATURE_LABELS
from app.schemas import ContributingFactor


def _format_plain_explanation(feature: str, value: float | None, impact: float, is_risk_model: bool) -> str:
    label = FEATURE_LABELS.get(feature, feature)
    val_str = f"{value:.2f}" if value is not None and not np.isnan(value) else "unavailable"
    if is_risk_model:
        effect = "increases estimated academic risk" if impact > 0 else "reduces estimated academic risk"
    else:
        effect = "supports a higher forecasted score" if impact > 0 else "pulls the forecasted score downward"
    return f"{label} (observed: {val_str}) {effect}."


def explain_individual_prediction(
    raw_pipeline: Pipeline,
    X_row: pd.DataFrame,
    is_risk_model: bool = False,
    top_k: int = 5,
) -> list[ContributingFactor]:
    """
    Model-appropriate local explanation:
    1. Optional SHAP TreeExplainer/LinearExplainer if `shap` is installed.
    2. Exact standardized coefficient contributions for linear/ridge/logistic models.
    3. Median-baseline single-feature occlusion for tree/ensemble models.
    """
    prep = raw_pipeline.named_steps["prep"]
    estimator = raw_pipeline.named_steps["model"]
    X_trans = prep.transform(X_row)
    imp_medians = prep.named_steps["imputer"].statistics_
    row_dict = X_row.iloc[0].to_dict()

    contributions: np.ndarray | None = None

    # 1. Optional SHAP
    try:
        import shap  # type: ignore

        if hasattr(estimator, "tree_") or hasattr(estimator, "estimators_"):
            explainer = shap.TreeExplainer(estimator)
            sv = explainer.shap_values(X_trans)
            if isinstance(sv, list):
                contributions = np.asarray(sv[1][0], dtype=float)
            elif np.ndim(sv) == 3:
                contributions = np.asarray(sv[0, :, 1], dtype=float)
            else:
                contributions = np.asarray(sv[0], dtype=float)
    except Exception:
        contributions = None

    # 2. Exact linear contributions
    if contributions is None and hasattr(estimator, "coef_"):
        coef = np.ravel(estimator.coef_)
        contributions = coef * X_trans[0]

    # 3. Deterministic baseline-perturbation fallback
    if contributions is None:
        if is_risk_model and hasattr(raw_pipeline, "predict_proba"):
            base_val = float(raw_pipeline.predict_proba(X_row)[0, 1])
        else:
            base_val = float(raw_pipeline.predict(X_row)[0])

        contribs = []
        for idx, col in enumerate(FEATURE_COLUMNS):
            perturbed = X_row.copy()
            perturbed.iloc[0, idx] = imp_medians[idx]
            if is_risk_model and hasattr(raw_pipeline, "predict_proba"):
                pert_val = float(raw_pipeline.predict_proba(perturbed)[0, 1])
            else:
                pert_val = float(raw_pipeline.predict(perturbed)[0])
            contribs.append(base_val - pert_val)
        contributions = np.asarray(contribs, dtype=float)

    factors: list[ContributingFactor] = []
    for idx, col in enumerate(FEATURE_COLUMNS):
        imp_val = float(contributions[idx])
        obs_raw = row_dict.get(col)
        obs_val = None if obs_raw is None or np.isnan(obs_raw) else float(obs_raw)

        if abs(imp_val) < 1e-6:
            direction = "neutral"
        elif is_risk_model:
            direction = "increases_risk_or_lowers_score" if imp_val > 0 else "decreases_risk_or_raises_score"
        else:
            direction = "decreases_risk_or_raises_score" if imp_val > 0 else "increases_risk_or_lowers_score"

        factors.append(
            ContributingFactor(
                feature=col,
                label=FEATURE_LABELS.get(col, col),
                observed_value=round(obs_val, 3) if obs_val is not None else None,
                impact=round(imp_val, 4),
                direction=direction,
                explanation=_format_plain_explanation(col, obs_val, imp_val, is_risk_model),
            )
        )

    factors.sort(key=lambda f: abs(f.impact), reverse=True)
    return factors[:top_k]