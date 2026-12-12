import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import predictiveService from "../../services/predictiveService";

function WhatIfSimulatorCard({ role, studentId }) {
  const [attendancePct, setAttendancePct] = useState(85);
  const [assignmentPct, setAssignmentPct] = useState(90);
  const [scoreDelta, setScoreDelta] = useState(10);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  const handleSimulate = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await predictiveService.runWhatIf(role, studentId, {
        targetAttendancePct: Number(attendancePct),
        targetAssignmentCompletionRate: Number(assignmentPct),
        assessmentScoreDelta: Number(scoreDelta),
      });
      setResult(res);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to run scenario simulation.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "14px", padding: "18px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px" }}>
        <SlidersHorizontal size={18} color="#2160F5" />
        <h4 style={{ margin: 0, fontSize: "15px", fontWeight: 700, color: "#0f172a" }}>What-If Academic Simulator</h4>
      </div>

      <form onSubmit={handleSimulate} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "12px", alignItems: "end" }}>
        <div>
          <label style={{ display: "block", fontSize: "11px", fontWeight: 600, color: "#475569", marginBottom: "4px" }}>
            Target Attendance ({attendancePct}%)
          </label>
          <input type="range" min="40" max="100" value={attendancePct} onChange={(e) => setAttendancePct(e.target.value)} style={{ width: "100%" }} />
        </div>
        <div>
          <label style={{ display: "block", fontSize: "11px", fontWeight: 600, color: "#475569", marginBottom: "4px" }}>
            Assignment Completion ({assignmentPct}%)
          </label>
          <input type="range" min="0" max="100" value={assignmentPct} onChange={(e) => setAssignmentPct(e.target.value)} style={{ width: "100%" }} />
        </div>
        <div>
          <label style={{ display: "block", fontSize: "11px", fontWeight: 600, color: "#475569", marginBottom: "4px" }}>
            Assessment Change ({scoreDelta >= 0 ? `+${scoreDelta}` : scoreDelta}%)
          </label>
          <input type="range" min="-20" max="25" value={scoreDelta} onChange={(e) => setScoreDelta(e.target.value)} style={{ width: "100%" }} />
        </div>
        <button
          type="submit"
          disabled={loading}
          style={{ padding: "9px 14px", borderRadius: "8px", border: "none", background: "#2160F5", color: "#fff", fontWeight: 600, fontSize: "12px", cursor: "pointer" }}
        >
          {loading ? "Simulating..." : "Simulate Scenario"}
        </button>
      </form>

      {error && <p style={{ marginTop: "10px", fontSize: "12px", color: "#b91c1c" }}>{error}</p>}

      {result && (
        <div style={{ marginTop: "14px", background: "#f8fafc", borderRadius: "10px", padding: "12px", fontSize: "12px" }}>
          {result.dataSufficiencyStatus === "sufficient" || result.data_sufficiency_status === "sufficient" ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "18px" }}>
              <div>
                <strong>Baseline Score:</strong> {result.baseline_predicted_score ?? "N/A"}% →{" "}
                <strong>Scenario Estimate:</strong> {result.scenario_predicted_score ?? "N/A"}% (
                {result.score_delta >= 0 ? "+" : ""}
                {result.score_delta ?? 0})
              </div>
              {result.is_probability_calibrated && result.scenario_risk_probability !== null && (
                <div>
                  <strong>Estimated Risk Probability:</strong> {(result.baseline_risk_probability * 100).toFixed(1)}% →{" "}
                  {(result.scenario_risk_probability * 100).toFixed(1)}%
                </div>
              )}
            </div>
          ) : (
            <p style={{ margin: 0, color: "#475569" }}>{result.message || "Insufficient trained model data for simulation."}</p>
          )}
          <p style={{ margin: "6px 0 0", fontSize: "11px", color: "#64748b" }}>{result.disclaimer}</p>
        </div>
      )}
    </div>
  );
}

export default WhatIfSimulatorCard;