import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  BrainCircuit,
  CheckCircle2,
  Cpu,
  Database,
  FileText,
  HelpCircle,
  Layers,
  MessageSquare,
  RefreshCw,
  Settings2,
  X,
} from "lucide-react";

import aiLearningService from "../../services/aiLearningService";

function AdminAILearningAnalytics() {
  const [analytics, setAnalytics] = useState(null);
  const [authorizedInst, setAuthorizedInst] = useState("ALL");
  const [settings, setSettings] = useState(null);

  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [form, setForm] = useState({
    maxUploadSizeMb: 20,
    maxDocumentsPerUser: 25,
    dailyAiRequestLimit: 100,
    chunkSizeTokens: 800,
    chunkOverlapTokens: 120,
    retrievalTopK: 5,
    minSimilarityScore: 0.62,
    enabledFeatures: {
      qa: true,
      summarization: true,
      conceptExplanation: true,
      quizGenerator: true,
      flashcards: true,
      examPreparation: true,
      multilingual: true,
    },
  });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const [anaRes, setRes] = await Promise.all([
        aiLearningService.getAdminAnalytics(),
        aiLearningService.getAdminSettings(),
      ]);

      if (anaRes?.success) {
        setAnalytics(anaRes.analytics);
        setAuthorizedInst(anaRes.authorizedInstitution || "ALL");
      }

      if (setRes?.success && setRes.settings) {
        const s = setRes.settings;
        setSettings(s);
        setForm({
          maxUploadSizeMb: s.maxUploadSizeMb ?? 20,
          maxDocumentsPerUser: s.maxDocumentsPerUser ?? 25,
          dailyAiRequestLimit: s.dailyAiRequestLimit ?? 100,
          chunkSizeTokens: s.chunkSizeTokens ?? 800,
          chunkOverlapTokens: s.chunkOverlapTokens ?? 120,
          retrievalTopK: s.retrievalTopK ?? 5,
          minSimilarityScore: s.minSimilarityScore ?? 0.62,
          enabledFeatures: {
            qa: s.enabledFeatures?.qa !== false,
            summarization: s.enabledFeatures?.summarization !== false,
            conceptExplanation:
              s.enabledFeatures?.conceptExplanation !== false,
            quizGenerator: s.enabledFeatures?.quizGenerator !== false,
            flashcards: s.enabledFeatures?.flashcards !== false,
            examPreparation: s.enabledFeatures?.examPreparation !== false,
            multilingual: s.enabledFeatures?.multilingual !== false,
          },
        });
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load AI Learning analytics and settings."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    setError("");
    setNotice("");

    try {
      const payload = {
        maxUploadSizeMb: Number(form.maxUploadSizeMb),
        maxDocumentsPerUser: Number(form.maxDocumentsPerUser),
        dailyAiRequestLimit: Number(form.dailyAiRequestLimit),
        chunkSizeTokens: Number(form.chunkSizeTokens),
        chunkOverlapTokens: Number(form.chunkOverlapTokens),
        retrievalTopK: Number(form.retrievalTopK),
        minSimilarityScore: Number(form.minSimilarityScore),
        enabledFeatures: form.enabledFeatures,
      };
      const res = await aiLearningService.updateAdminSettings(payload);
      setNotice(res?.message || "AI Learning settings updated.");
      setShowSettingsModal(false);
      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to save AI Learning settings."
      );
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <section className="admin-panel" style={{ padding: "24px" }}>
      <div
        className="admin-panel-heading"
        style={{ flexWrap: "wrap", gap: "12px", marginBottom: "20px" }}
      >
        <div>
          <h3 style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <BrainCircuit size={20} color="#2160F5" />
            AI Learning Assistant Analytics & Controls
          </h3>
          <p>
            Aggregated RAG indexing health, usage metrics, and policy limits
            {authorizedInst !== "ALL"
              ? ` · Scoped to ${authorizedInst}`
              : ""}
            . Private student document contents and chat histories are never
            exposed.
          </p>
        </div>

        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            style={primaryBtnStyle}
          >
            <Settings2 size={16} />
            Configure Limits & Features
          </button>
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            style={secondaryBtnStyle}
          >
            <RefreshCw size={16} className={loading ? "admin-spin" : ""} />
            Refresh
          </button>
        </div>
      </div>

      {error ? (
        <div style={errorBannerStyle}>
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      ) : null}

      {notice ? (
        <div style={successBannerStyle}>
          <CheckCircle2 size={18} />
          <span>{notice}</span>
        </div>
      ) : null}

      {loading ? (
        <div style={{ textAlign: "center", padding: "50px 20px" }}>
          <RefreshCw size={28} className="admin-spin" />
          <p style={{ color: "#64748b", marginTop: "10px" }}>
            Loading AI Learning metrics...
          </p>
        </div>
      ) : analytics ? (
        <>
          {/* KPI Grid */}
          <div style={kpiGridStyle}>
            <div style={kpiCardStyle}>
              <div style={{ ...kpiIconStyle, background: "#eff6ff", color: "#2160F5" }}>
                <FileText size={20} />
              </div>
              <p style={kpiLabelStyle}>Indexed Documents (Ready)</p>
              <h2 style={kpiValueStyle}>
                {analytics.totalIndexedDocuments} / {analytics.totalDocuments}
              </h2>
              <span style={kpiSubStyle}>
                Success rate: {analytics.processingSuccessRate}% · Failed:{" "}
                {analytics.failedDocumentCount}
              </span>
            </div>

            <div style={kpiCardStyle}>
              <div style={{ ...kpiIconStyle, background: "#ecfdf5", color: "#059669" }}>
                <Database size={20} />
              </div>
              <p style={kpiLabelStyle}>Total Processed Chunks</p>
              <h2 style={kpiValueStyle}>{analytics.totalProcessedChunks}</h2>
              <span style={kpiSubStyle}>
                Stored vector embeddings in Atlas
              </span>
            </div>

            <div style={kpiCardStyle}>
              <div style={{ ...kpiIconStyle, background: "#f5f3ff", color: "#7c3aed" }}>
                <MessageSquare size={20} />
              </div>
              <p style={kpiLabelStyle}>AI Learning Conversations</p>
              <h2 style={kpiValueStyle}>{analytics.totalConversations}</h2>
              <span style={kpiSubStyle}>
                Flashcard sets: {analytics.totalFlashcardSets}
              </span>
            </div>

            <div style={kpiCardStyle}>
              <div style={{ ...kpiIconStyle, background: "#fffbeb", color: "#d97706" }}>
                <HelpCircle size={20} />
              </div>
              <p style={kpiLabelStyle}>Quizzes Generated</p>
              <h2 style={kpiValueStyle}>{analytics.quizGenerationCount}</h2>
              <span style={kpiSubStyle}>
                Published: {analytics.publishedQuizzesCount} · Attempts:{" "}
                {analytics.totalQuizAttempts}
              </span>
            </div>

            <div style={kpiCardStyle}>
              <div style={{ ...kpiIconStyle, background: "#fef2f2", color: "#dc2626" }}>
                <Cpu size={20} />
              </div>
              <p style={kpiLabelStyle}>AI API Requests</p>
              <h2 style={kpiValueStyle}>
                {analytics.aiApiUsage?.totalAiRequests ?? 0}
              </h2>
              <span style={kpiSubStyle}>
                Embedding calls:{" "}
                {analytics.aiApiUsage?.totalEmbeddingCalls ?? 0}
              </span>
            </div>
          </div>

          {/* Current Active Policy Snapshot */}
          {settings ? (
            <div style={policyBoxStyle}>
              <strong style={{ fontSize: "13px", color: "#1e293b" }}>
                Active RAG & Quota Policy ({settings.institutionCode}):
              </strong>
              <span style={{ fontSize: "12px", color: "#475569" }}>
                Max File: {settings.maxUploadSizeMb} MB · Max Docs/User:{" "}
                {settings.maxDocumentsPerUser} · Daily AI Limit:{" "}
                {settings.dailyAiRequestLimit} · Chunk: {settings.chunkSizeTokens}{" "}
                tokens (Overlap {settings.chunkOverlapTokens}) · Top-K:{" "}
                {settings.retrievalTopK}
              </span>
            </div>
          ) : null}

          {/* Institution-wise & Subject-wise Breakdown */}
          <div style={tablesGridStyle}>
            <div style={cardStyle}>
              <h4 style={cardTitleStyle}>
                <Layers size={16} /> Institution-wise Usage
              </h4>
              {analytics.institutionWiseUsage?.length > 0 ? (
                <div style={{ overflowX: "auto" }}>
                  <table style={tableStyle}>
                    <thead>
                      <tr style={{ background: "#f8fafc" }}>
                        <th style={thStyle}>Institution</th>
                        <th style={thStyle}>Total Docs</th>
                        <th style={thStyle}>Ready</th>
                        <th style={thStyle}>Failed</th>
                        <th style={thStyle}>Chunks</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analytics.institutionWiseUsage.map((row) => (
                        <tr key={row.institutionCode} style={{ borderBottom: "1px solid #e2e8f0" }}>
                          <td style={tdStyle}>
                            <strong>{row.institutionCode}</strong>
                          </td>
                          <td style={tdStyle}>{row.totalDocuments}</td>
                          <td style={tdStyle}>{row.readyDocuments}</td>
                          <td style={tdStyle}>{row.failedDocuments}</td>
                          <td style={tdStyle}>{row.totalChunks}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p style={{ fontSize: "13px", color: "#64748b" }}>
                  No institution document activity recorded yet.
                </p>
              )}
            </div>

            <div style={cardStyle}>
              <h4 style={cardTitleStyle}>
                <FileText size={16} /> Subject-wise Usage
              </h4>
              {analytics.subjectWiseUsage?.length > 0 ? (
                <div style={{ overflowX: "auto" }}>
                  <table style={tableStyle}>
                    <thead>
                      <tr style={{ background: "#f8fafc" }}>
                        <th style={thStyle}>Subject</th>
                        <th style={thStyle}>Code</th>
                        <th style={thStyle}>Documents</th>
                        <th style={thStyle}>Chunks</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analytics.subjectWiseUsage.map((row) => (
                        <tr key={row.subjectId} style={{ borderBottom: "1px solid #e2e8f0" }}>
                          <td style={tdStyle}>
                            <strong>{row.subjectName}</strong>
                          </td>
                          <td style={tdStyle}>{row.subjectCode || "—"}</td>
                          <td style={tdStyle}>{row.documentCount}</td>
                          <td style={tdStyle}>{row.totalChunks}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p style={{ fontSize: "13px", color: "#64748b" }}>
                  No subject-linked AI documents indexed yet.
                </p>
              )}
            </div>
          </div>
        </>
      ) : null}

      {/* Settings Configuration Modal */}
      {showSettingsModal ? (
        <div
          style={modalOverlayStyle}
          onClick={() => !savingSettings && setShowSettingsModal(false)}
        >
          <div style={modalBodyStyle} onClick={(e) => e.stopPropagation()}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                borderBottom: "1px solid #e2e8f0",
                paddingBottom: "12px",
                marginBottom: "16px",
              }}
            >
              <h3 style={{ margin: 0, fontSize: "16px" }}>
                Configure AI Learning Limits & Features
              </h3>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                style={{
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveSettings}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "12px",
                }}
              >
                <div>
                  <label style={labelStyle}>Max Upload Size (MB)</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={form.maxUploadSizeMb}
                    onChange={(e) =>
                      setForm({ ...form, maxUploadSizeMb: e.target.value })
                    }
                    style={inputStyle}
                    required
                  />
                </div>
                <div>
                  <label style={labelStyle}>Max Documents Per User</label>
                  <input
                    type="number"
                    min="1"
                    max="500"
                    value={form.maxDocumentsPerUser}
                    onChange={(e) =>
                      setForm({ ...form, maxDocumentsPerUser: e.target.value })
                    }
                    style={inputStyle}
                    required
                  />
                </div>
                <div>
                  <label style={labelStyle}>Daily AI Request Limit</label>
                  <input
                    type="number"
                    min="5"
                    max="5000"
                    value={form.dailyAiRequestLimit}
                    onChange={(e) =>
                      setForm({ ...form, dailyAiRequestLimit: e.target.value })
                    }
                    style={inputStyle}
                    required
                  />
                </div>
                <div>
                  <label style={labelStyle}>Retrieval Top-K Results</label>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={form.retrievalTopK}
                    onChange={(e) =>
                      setForm({ ...form, retrievalTopK: e.target.value })
                    }
                    style={inputStyle}
                    required
                  />
                </div>
                <div>
                  <label style={labelStyle}>Chunk Size (Tokens)</label>
                  <input
                    type="number"
                    min="200"
                    max="2000"
                    value={form.chunkSizeTokens}
                    onChange={(e) =>
                      setForm({ ...form, chunkSizeTokens: e.target.value })
                    }
                    style={inputStyle}
                    required
                  />
                </div>
                <div>
                  <label style={labelStyle}>Chunk Overlap (Tokens)</label>
                  <input
                    type="number"
                    min="0"
                    max="500"
                    value={form.chunkOverlapTokens}
                    onChange={(e) =>
                      setForm({ ...form, chunkOverlapTokens: e.target.value })
                    }
                    style={inputStyle}
                    required
                  />
                </div>
              </div>

              <div style={{ marginTop: "16px" }}>
                <label style={labelStyle}>Enabled Learning Features</label>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: "8px",
                    fontSize: "12px",
                  }}
                >
                  {[
                    { key: "qa", label: "RAG Q&A" },
                    { key: "summarization", label: "Summarization" },
                    { key: "conceptExplanation", label: "Concept Explanation" },
                    { key: "quizGenerator", label: "Quiz Generator" },
                    { key: "flashcards", label: "Flashcards" },
                    { key: "examPreparation", label: "Exam Preparation" },
                    { key: "multilingual", label: "Multilingual (Telugu/Hindi)" },
                  ].map((feat) => (
                    <label
                      key={feat.key}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        cursor: "pointer",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(form.enabledFeatures[feat.key])}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            enabledFeatures: {
                              ...form.enabledFeatures,
                              [feat.key]: e.target.checked,
                            },
                          })
                        }
                      />
                      {feat.label}
                    </label>
                  ))}
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: "10px",
                  marginTop: "20px",
                }}
              >
                <button
                  type="button"
                  onClick={() => setShowSettingsModal(false)}
                  style={secondaryBtnStyle}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSettings}
                  style={primaryBtnStyle}
                >
                  {savingSettings ? "Saving..." : "Save Settings"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </section>
  );
}

const primaryBtnStyle = {
  display: "inline-flex",
  alignItems: "center",
  gap: "6px",
  padding: "9px 14px",
  borderRadius: "8px",
  border: "none",
  background: "#2160F5",
  color: "#ffffff",
  fontWeight: 600,
  fontSize: "13px",
  cursor: "pointer",
};

const secondaryBtnStyle = {
  display: "inline-flex",
  alignItems: "center",
  gap: "6px",
  padding: "9px 14px",
  borderRadius: "8px",
  border: "1px solid #cbd5e1",
  background: "#ffffff",
  color: "#334155",
  fontWeight: 600,
  fontSize: "13px",
  cursor: "pointer",
};

const errorBannerStyle = {
  display: "flex",
  alignItems: "center",
  gap: "8px",
  padding: "12px",
  borderRadius: "8px",
  background: "#fef2f2",
  color: "#b91c1c",
  marginBottom: "14px",
  fontSize: "13px",
};

const successBannerStyle = {
  display: "flex",
  alignItems: "center",
  gap: "8px",
  padding: "12px",
  borderRadius: "8px",
  background: "#dcfce7",
  color: "#166534",
  marginBottom: "14px",
  fontSize: "13px",
};

const kpiGridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
  gap: "14px",
  marginBottom: "18px",
};

const kpiCardStyle = {
  background: "#ffffff",
  border: "1px solid #e2e8f0",
  borderRadius: "12px",
  padding: "16px",
};

const kpiIconStyle = {
  width: "38px",
  height: "38px",
  borderRadius: "10px",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  marginBottom: "10px",
};

const kpiLabelStyle = {
  margin: "0 0 4px",
  fontSize: "12px",
  color: "#64748b",
  fontWeight: 600,
};

const kpiValueStyle = {
  margin: "0 0 4px",
  fontSize: "22px",
  fontWeight: 700,
  color: "#0f172a",
};

const kpiSubStyle = {
  fontSize: "11px",
  color: "#64748b",
};

const policyBoxStyle = {
  display: "flex",
  flexWrap: "wrap",
  gap: "8px",
  alignItems: "center",
  background: "#f8fafc",
  border: "1px solid #e2e8f0",
  borderRadius: "10px",
  padding: "12px 16px",
  marginBottom: "20px",
};

const tablesGridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))",
  gap: "18px",
};

const cardStyle = {
  background: "#ffffff",
  border: "1px solid #e2e8f0",
  borderRadius: "12px",
  padding: "18px",
};

const cardTitleStyle = {
  margin: "0 0 12px",
  fontSize: "14px",
  fontWeight: 700,
  color: "#0f172a",
  display: "flex",
  alignItems: "center",
  gap: "8px",
};

const tableStyle = {
  width: "100%",
  borderCollapse: "collapse",
  textAlign: "left",
};

const thStyle = {
  padding: "10px",
  fontSize: "12px",
  color: "#475569",
  borderBottom: "1px solid #e2e8f0",
};

const tdStyle = {
  padding: "10px",
  fontSize: "13px",
  color: "#334155",
};

const modalOverlayStyle = {
  position: "fixed",
  inset: 0,
  background: "rgba(15, 23, 42, 0.55)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: "16px",
  zIndex: 60,
};

const modalBodyStyle = {
  background: "#ffffff",
  borderRadius: "14px",
  padding: "22px",
  width: "100%",
  maxWidth: "560px",
  maxHeight: "90vh",
  overflowY: "auto",
};

const labelStyle = {
  display: "block",
  fontSize: "12px",
  fontWeight: 600,
  color: "#475569",
  marginBottom: "6px",
};

const inputStyle = {
  width: "100%",
  padding: "9px 10px",
  borderRadius: "8px",
  border: "1px solid #cbd5e1",
  fontSize: "13px",
};

export default AdminAILearningAnalytics;