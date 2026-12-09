import axios from "axios";
import API from "../config/api";

const getRoleToken = (role) => {
  const key = `${role}Token`;
  return sessionStorage.getItem(key) || localStorage.getItem(key) || "";
};

const getAuthConfig = (role, extra = {}) => {
  const token = getRoleToken(role);
  if (!token) {
    throw new Error(`${role} authentication token is missing.`);
  }
  return {
    ...extra,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(extra.headers || {}),
    },
  };
};

const analyticsService = {
  // ==========================================
  // ADMIN INSTITUTIONAL ANALYTICS
  // ==========================================
  async getAdminOverview(params = {}) {
    const res = await axios.get(
      `${API.analytics}/admin/overview`,
      getAuthConfig("admin", { params })
    );
    return res.data;
  },

  async exportAdminCsv(params = {}) {
    const res = await axios.get(
      `${API.analytics}/export`,
      getAuthConfig("admin", { params, responseType: "blob" })
    );
    return res.data;
  },

  async getAnalyticsSettings(institutionCode = "") {
    const params = institutionCode ? { institutionCode } : {};
    const res = await axios.get(
      `${API.analytics}/settings`,
      getAuthConfig("admin", { params })
    );
    return res.data;
  },

  async updateAnalyticsSettings(payload) {
    const res = await axios.put(
      `${API.analytics}/settings`,
      payload,
      getAuthConfig("admin")
    );
    return res.data;
  },

  async runRiskEvaluation(role = "admin", payload = {}) {
    const res = await axios.post(
      `${API.analytics}/risk-assessment/run`,
      payload,
      getAuthConfig(role)
    );
    return res.data;
  },

  // ==========================================
  // TEACHER ANALYTICS
  // ==========================================
  async getTeacherStudentsAnalytics(params = {}) {
    const res = await axios.get(
      `${API.analytics}/teacher/students`,
      getAuthConfig("teacher", { params })
    );
    return res.data;
  },

  // ==========================================
  // STUDENT ANALYTICS
  // ==========================================
  async getStudentMeAnalytics(params = {}) {
    const res = await axios.get(
      `${API.analytics}/student/me`,
      getAuthConfig("student", { params })
    );
    return res.data;
  },

  // ==========================================
  // PARENT ANALYTICS & MEETING REQUEST
  // ==========================================
  async getParentChildAnalytics() {
    const res = await axios.get(
      `${API.analytics}/parent/child`,
      getAuthConfig("parent")
    );
    return res.data;
  },

  async getParentNotifications(params = { limit: 10 }) {
    const res = await axios.get(
      `${API.notification}/parent`,
      getAuthConfig("parent", { params })
    );
    return res.data;
  },

  async requestParentMeeting(studentId, payload) {
    const res = await axios.post(
      `${API.meeting}/request/${studentId}`,
      payload,
      getAuthConfig("parent")
    );
    return res.data;
  },

  // ==========================================
  // SHARED MULTI-ROLE ENDPOINTS
  // ==========================================
  async getStudentAnalyticsById(role, studentId, params = {}) {
    const res = await axios.get(
      `${API.analytics}/student/${studentId}`,
      getAuthConfig(role, { params })
    );
    return res.data;
  },

  async generateRecommendations(role, studentId = null) {
    const payload = studentId ? { studentId } : {};
    const res = await axios.post(
      `${API.analytics}/recommendations`,
      payload,
      getAuthConfig(role)
    );
    return res.data;
  },

  // ==========================================
  // INTERVENTION MANAGEMENT
  // ==========================================
  async getInterventions(role, params = {}) {
    const res = await axios.get(
      `${API.interventions}`,
      getAuthConfig(role, { params })
    );
    return res.data;
  },

  async createIntervention(payload) {
    const res = await axios.post(
      `${API.interventions}`,
      payload,
      getAuthConfig("teacher")
    );
    return res.data;
  },

  async updateIntervention(role, id, payload) {
    const res = await axios.patch(
      `${API.interventions}/${id}`,
      payload,
      getAuthConfig(role)
    );
    return res.data;
  },
};

export default analyticsService;