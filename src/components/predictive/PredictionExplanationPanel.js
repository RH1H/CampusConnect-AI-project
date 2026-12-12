import { AlertCircle, BrainCircuit, Info, Sparkles } from "lucide-react";

const RISK_STYLES = {
  high: { bg: "#fee2e2", color: "#b91c1c", label: "High Risk" },
  moderate: { bg: "#fef3c7", color: "#92400e", label: "Moderate Risk" },
  low: { bg: "#dcfce7", color: "#166534", label: "Low Risk" },
  insufficient_data: { bg: "#f1f5f9", color: "#475569", label: "Insufficient Data" },
};

function PredictionExplanationPanel({ predictions = [], guidance = null, title = "Predictive Forecast & Explainability" }) {
  const scorePred = predictions.find((p) => p.predictionTarget === "future_assessment_score");
  const trendPred = predictions.find((p) => p.predictionTarget === "future_performance_trend");
  const riskPred = predictions.find((p) => p.predictionTarget === "academic_risk_probability");
  const attPred = predictions.find((p) => p.predictionTarget === "attendance_forecast");
  const subjectPreds = predictions.filter((p) => p.predictionTarget === "subject_risk_probability");

  const mainStatus =
    riskPred?.dataSufficiencyStatus || scorePred?.dataSufficiencyStatus || "insufficient_data";
  const badge = RISK_STYLES[riskPred?.riskCategory || scorePred?.riskCategory || "insufficient_data"] || RISK_STYLES.insufficient_data;
  const factors = riskPred?.contributingFactors?.length
    ? riskPred.contributingFactors
    : scorePred?.contributingFactors || [];

  return (
    <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "14px", padding: "18px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "12px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <BrainCircuit size={18} color="#2160F5" />
          <h4 style={{ margin: 0, fontSize: "15px", fontWeight: 700, color: "#0f172a" }}>{title}</h4>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span style={{ padding: "4px 10px", borderRadius: "999px", fontSize: "11px", fontWeight: 700, background: badge.bg, color: badge.color }}>
            {badge.label}
          </span>
          {scorePred?.modelVersion && (
            <span style={{ fontSize: "11px", color: "#64748b" }}>
              Model {scorePred.modelVersion} · Horizon {scorePred.forecastHorizon}
            </span>
          )}
        </div>
      </div>

      {mainStatus !== "sufficient" ? (
        <div style={{ display: "flex", gap: "8px", alignItems: "flex-start", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "12px", fontSize: "12px", color: "#475569" }}>
          <Info size={16} style={{ flexShrink: 0, marginTop: "2px" }} />
          <div>
            <strong>{mainStatus === "fallback_rule_based" ? "Rule-Based Fallback Active:" : "Insufficient Longitudinal Data:"}</strong>{" "}
            {riskPred?.notes?.[0] || "Not enough historical time-ordered data to display ML forecasts yet. Actual observed results remain shown."}
          </div>
        </div>
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "10px", marginBottom: "14px" }}>
            <div style={{ background: "#eff6ff", borderRadius: "10px", padding: "12px" }}>
              <div style={{ fontSize: "11px", color: "#1d4ed8", fontWeight: 600 }}>Predicted Score (Forecast)</div>
              <div style={{ fontSize: "20px", fontWeight: 700, color: "#0f172a" }}>
                {scorePred?.predictedValue !== null && scorePred?.predictedValue !== undefined ? `${scorePred.predictedValue}%` : "N/A"}
              </div>
              <div style={{ fontSize: "11px", color: "#475569" }}>
                Observed Now: {scorePred?.currentObservedValue !== null && scorePred?.currentObservedValue !== undefined ? `${scorePred.currentObservedValue}%` : "N/A"}
              </div>
            </div>

            <div style={{ background: "#f8fafc", borderRadius: "10px", padding: "12px" }}>
              <div style={{ fontSize: "11px", color: "#475569", fontWeight: 600 }}>Forecasted Trend</div>
              <div style={{ fontSize: "20px", fontWeight: 700, color: (trendPred?.predictedValue || 0) >= 0 ? "#059669" : "#dc2626" }}>
                {trendPred?.predictedValue !== null && trendPred?.predictedValue !== undefined
                  ? `${trendPred.predictedValue >= 0 ? "+" : ""}${trendPred.predictedValue} pts`
                  : "N/A"}
              </div>
              {scorePred?.uncertainty?.supported && (
                <div style={{ fontSize: "11px", color: "#64748b" }}>
                  Range: {scorePred.uncertainty.lowerBound}% – {scorePred.uncertainty.upperBound}%
                </div>
              )}
            </div>

            {riskPred && (
              <div style={{ background: "#fffbeb", borderRadius: "10px", padding: "12px" }}>
                <div style={{ fontSize: "11px", color: "#92400e", fontWeight: 600 }}>
                  {riskPred.isProbabilityCalibrated ? "Calibrated Risk Probability" : "Risk Tier (Uncalibrated Score)"}
                </div>
                <div style={{ fontSize: "20px", fontWeight: 700, color: "#0f172a" }}>
                  {riskPred.isProbabilityCalibrated && riskPred.riskProbability !== null
                    ? `${(riskPred.riskProbability * 100).toFixed(1)}%`
                    : badge.label}
                </div>
                <div style={{ fontSize: "11px", color: "#64748b" }}>
                  {riskPred.isProbabilityCalibrated ? "Calibrated via holdout split" : "Not a confidence percentage"}
                </div>
              </div>
            )}

            {attPred && (
              <div style={{ background: "#ecfdf5", borderRadius: "10px", padding: "12px" }}>
                <div style={{ fontSize: "11px", color: "#047857", fontWeight: 600 }}>Attendance Forecast</div>
                <div style={{ fontSize: "20px", fontWeight: 700, color: "#0f172a" }}>{attPred.predictedValue}%</div>
                <div style={{ fontSize: "11px", color: "#64748b" }}>Current: {attPred.currentObservedValue ?? "N/A"}%</div>
              </div>
            )}
          </div>

          {factors.length > 0 && (
            <div style={{ marginBottom: "12px" }}>
              <div style={{ fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                Key Contributing Factors (Individual Explanation)
              </div>
              <div style={{ display: "grid", gap: "6px" }}>
                {factors.map((f, idx) => (
                  <div key={idx} style={{ background: "#f8fafc", borderRadius: "8px", padding: "8px 10px", fontSize: "12px", color: "#334155" }}>
                    {f.explanation}
                  </div>
                ))}
              </div>
            </div>
          )}

          {subjectPreds.length > 0 && (
            <div style={{ marginBottom: "12px" }}>
              <div style={{ fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>Subject-Wise Risk Forecasts</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                {subjectPreds.map((sp) => {
                  const st = RISK_STYLES[sp.riskCategory] || RISK_STYLES.insufficient_data;
                  return (
                    <span key={sp.subjectName} style={{ padding: "5px 10px", borderRadius: "8px", fontSize: "11px", fontWeight: 600, background: st.bg, color: st.color }}>
                      {sp.subjectName}: {st.label}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {guidance?.summary && (
        <div style={{ marginTop: "10px", background: "#eff6ff", borderRadius: "10px", padding: "12px", fontSize: "12px", color: "#1e3a8a" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "6px", fontWeight: 700, marginBottom: "4px" }}>
            <Sparkles size={14} />
            AI Guidance ({guidance.source})
          </div>
          <p style={{ margin: 0 }}>{guidance.summary}</p>
        </div>
      )}

      <div style={{ marginTop: "8px", display: "flex", alignItems: "center", gap: "6px", fontSize: "11px", color: "#64748b" }}>
        <AlertCircle size={13} />
        <span>Predictions are statistical forecasts to support early guidance and do not replace official grades.</span>
      </div>
    </div>
  );
}

export default PredictionExplanationPanel;