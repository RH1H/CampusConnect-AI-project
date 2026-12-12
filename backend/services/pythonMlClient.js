const AI_ENGINE_URL = String(process.env.AI_ENGINE_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
const AI_ENGINE_SERVICE_KEY = String(
  process.env.AI_ENGINE_SERVICE_KEY || "dev-insecure-change-me"
).trim();
const DEFAULT_TIMEOUT_MS = Number(process.env.AI_ENGINE_TIMEOUT_MS || 15000);

const callPythonEngine = async (path, { method = "GET", body = null, timeoutMs = DEFAULT_TIMEOUT_MS, auth = true } = {}) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const headers = { "Content-Type": "application/json" };
    if (auth) {
      headers["X-Service-Key"] = AI_ENGINE_SERVICE_KEY;
    }

    const response = await fetch(`${AI_ENGINE_URL}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const text = await response.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = { raw: text };
    }

    if (!response.ok) {
      return {
        ok: false,
        unavailable: false,
        status: response.status,
        message: data?.detail || data?.message || `AI Engine responded with ${response.status}`,
        data,
      };
    }

    return { ok: true, unavailable: false, status: response.status, data };
  } catch (error) {
    const isAbort = error?.name === "AbortError";
    return {
      ok: false,
      unavailable: true,
      status: 503,
      message: isAbort
        ? "Python AI engine request timed out."
        : `Python AI engine unavailable: ${error?.message || "connection failed"}`,
      data: null,
    };
  } finally {
    clearTimeout(timer);
  }
};

module.exports = {
  checkHealth: () => callPythonEngine("/health", { method: "GET", timeoutMs: 5000, auth: false }),
  triggerTraining: (payload) => callPythonEngine("/ml/train", { method: "POST", body: payload, timeoutMs: 30000 }),
  getTrainingJobStatus: (jobId) => callPythonEngine(`/ml/train/${encodeURIComponent(jobId)}`, { method: "GET", timeoutMs: 10000 }),
  predictStudent: (payload) => callPythonEngine("/ml/predict", { method: "POST", body: payload, timeoutMs: 15000 }),
  predictBatch: (payload) => callPythonEngine("/ml/predict-batch", { method: "POST", body: payload, timeoutMs: 30000 }),
  runWhatIf: (payload) => callPythonEngine("/ml/what-if", { method: "POST", body: payload, timeoutMs: 15000 }),
  getModelInfo: (institutionCode) =>
    callPythonEngine(`/ml/model-info?institution_token=${encodeURIComponent(institutionCode)}`, {
      method: "GET",
      timeoutMs: 10000,
    }),
};