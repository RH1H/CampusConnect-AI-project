
import axios from "axios";
import API from "../config/api";

const resolveLeavesBaseUrl = () => {
  if (API?.leaves) {
    return API.leaves;
  }
  if (typeof API?.admin === "string" && API.admin.trim()) {
    return API.admin.replace(/\/admin\/?$/, "/leaves");
  }
  const root = String(
    import.meta.env.VITE_API_URL || "http://localhost:5000"
  ).replace(/\/+$/, "");
  return `${root}/api/leaves`;
};

const LEAVES_API_URL = resolveLeavesBaseUrl();

export const getRoleToken = (role) => {
  const tokenKey = `${role}Token`;
  return (
    sessionStorage.getItem(tokenKey) ||
    localStorage.getItem(tokenKey) ||
    ""
  );
};

const getAuthHeaders = (role) => {
  const token = getRoleToken(role);
  return {
    Authorization: `Bearer ${token}`,
  };
};

const buildFormData = ({ leaveType, startDate, endDate, reason, file }) => {
  const formData = new FormData();
  formData.append("leaveType", leaveType);
  formData.append("startDate", startDate);
  formData.append("endDate", endDate);
  formData.append("reason", reason);
  if (file) {
    formData.append("supportingDocument", file);
  }
  return formData;
};

const leaveService = {
  // ==========================================
  // STUDENT ENDPOINTS
  // ==========================================
  getStudentLeaves: async (params = {}) => {
    const res = await axios.get(`${LEAVES_API_URL}/student`, {
      headers: getAuthHeaders("student"),
      params,
    });
    return res.data;
  },

  applyStudentLeave: async (payload) => {
    const formData = buildFormData(payload);
    const res = await axios.post(`${LEAVES_API_URL}/student`, formData, {
      headers: getAuthHeaders("student"),
    });
    return res.data;
  },

  cancelStudentLeave: async (leaveId) => {
    const res = await axios.patch(
      `${LEAVES_API_URL}/student/${leaveId}/cancel`,
      {},
      { headers: getAuthHeaders("student") }
    );
    return res.data;
  },

  // ==========================================
  // TEACHER ENDPOINTS
  // ==========================================
  getTeacherLeaves: async (params = {}) => {
    const res = await axios.get(`${LEAVES_API_URL}/teacher`, {
      headers: getAuthHeaders("teacher"),
      params,
    });
    return res.data;
  },

  reviewTeacherLeave: async (leaveId, { status, teacherRemarks }) => {
    const res = await axios.patch(
      `${LEAVES_API_URL}/teacher/${leaveId}/review`,
      { status, teacherRemarks },
      { headers: getAuthHeaders("teacher") }
    );
    return res.data;
  },

  // ==========================================
  // PARENT ENDPOINTS
  // ==========================================
  getParentLeaves: async (params = {}) => {
    const res = await axios.get(`${LEAVES_API_URL}/parent`, {
      headers: getAuthHeaders("parent"),
      params,
    });
    return res.data;
  },

  applyParentLeave: async (payload) => {
    const formData = buildFormData(payload);
    const res = await axios.post(`${LEAVES_API_URL}/parent`, formData, {
      headers: getAuthHeaders("parent"),
    });
    return res.data;
  },

  cancelParentLeave: async (leaveId) => {
    const res = await axios.patch(
      `${LEAVES_API_URL}/parent/${leaveId}/cancel`,
      {},
      { headers: getAuthHeaders("parent") }
    );
    return res.data;
  },

  // ==========================================
  // ADMIN ENDPOINTS
  // ==========================================
  getAdminLeaves: async (params = {}) => {
    const res = await axios.get(`${LEAVES_API_URL}/admin`, {
      headers: getAuthHeaders("admin"),
      params,
    });
    return res.data;
  },

  exportAdminLeavesCsv: async (params = {}) => {
    const res = await axios.get(`${LEAVES_API_URL}/admin/export`, {
      headers: getAuthHeaders("admin"),
      params,
      responseType: "blob",
    });
    return res.data;
  },

  // ==========================================
  // PROTECTED DOCUMENT STREAMING
  // ==========================================
  fetchSupportingDocumentBlob: async (
    leaveId,
    role,
    { download = false } = {}
  ) => {
    const res = await axios.get(`${LEAVES_API_URL}/${leaveId}/document`, {
      headers: getAuthHeaders(role),
      params: download ? { download: "true" } : {},
      responseType: "blob",
    });
    return res.data;
  },
};

export default leaveService;