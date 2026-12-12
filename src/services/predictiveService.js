import axios from "axios";
import API from "../config/api";

const getRoleToken = (role) => {
  const key = `${role}Token`;
  return sessionStorage.getItem(key) || localStorage.getItem(key) || "";
};

const getAuthConfig = (role, extra = {}) => {
  const token = getRoleToken(role);
  if (!token) throw new Error(`${role} authentication token is missing.`);
  return {
    ...extra,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(extra.headers || {}),
    },
  };
};

const predictiveService = {
  async getHealth(role) {
    const res = await axios.get(`${API.predictive}/health`, getAuthConfig(role));
    return res.data;
  },
  async getStudentPredictions(role, studentId, refresh = false) {
    const res = await axios.get(
      `${API.predictive}/student/${studentId}`,
      getAuthConfig(role, { params: refresh ? { refresh: "true" } : {} })
    );
    return res.data;
  },
  async generatePrediction(role, studentId = null, forecastHorizonDays = 30) {
    const res = await axios.post(
      `${API.predictive}/generate`,
      { studentId, forecastHorizonDays },
      getAuthConfig(role)
    );
    return res.data;
  },
  async runWhatIf(role, studentId, scenario) {
    const res = await axios.post(
      `${API.predictive}/what-if`,
      { studentId, scenario },
      getAuthConfig(role)
    );
    return res.data;
  },
  async getTeacherAssignments() {
    const res = await axios.get(
      `${API.predictive}/teacher/assignments`,
      getAuthConfig("teacher")
    );
    return res.data;
  },
  async getClassPredictions(assignmentId) {
    const res = await axios.get(
      `${API.predictive}/class/${assignmentId}`,
      getAuthConfig("teacher")
    );
    return res.data;
  },
  async createMlSuggestedIntervention(payload) {
    const res = await axios.post(
      `${API.predictive}/interventions/recommend`,
      payload,
      getAuthConfig("teacher")
    );
    return res.data;
  },
  async reviewIntervention(id, payload) {
    const res = await axios.patch(
      `${API.predictive}/interventions/${id}/review`,
      payload,
      getAuthConfig("teacher")
    );
    return res.data;
  },
  async getInstitutionTrends(institutionCode = "") {
    const params = institutionCode && institutionCode !== "all" ? { institutionCode } : {};
    const res = await axios.get(
      `${API.predictive}/institution`,
      getAuthConfig("admin", { params })
    );
    return res.data;
  },
  async trainModels(payload) {
    const res = await axios.post(
      `${API.predictive}/admin/train`,
      payload,
      getAuthConfig("admin")
    );
    return res.data;
  },
  async getTrainingStatus(institutionCode = "") {
    const params = institutionCode && institutionCode !== "all" ? { institutionCode } : {};
    const res = await axios.get(
      `${API.predictive}/admin/training-status`,
      getAuthConfig("admin", { params })
    );
    return res.data;
  },
  async getModelMetrics(institutionCode = "") {
    const params = institutionCode && institutionCode !== "all" ? { institutionCode } : {};
    const res = await axios.get(
      `${API.predictive}/admin/model-metrics`,
      getAuthConfig("admin", { params })
    );
    return res.data;
  },
};

export default predictiveService;