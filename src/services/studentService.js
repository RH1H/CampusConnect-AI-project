import axios from "axios";
import API from "../config/api";

const SERVER_ORIGIN = API.base.replace(/\/api\/?$/, "");

export const getStudentToken = () =>
  localStorage.getItem("studentToken") ||
  sessionStorage.getItem("studentToken");

export const getStoredStudentData = () => {
  const raw =
    localStorage.getItem("studentData") ||
    sessionStorage.getItem("studentData");

  if (!raw) return null;

  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export const setStoredStudentData = (student) => {
  if (!student) return;
  const storage = localStorage.getItem("studentToken")
    ? localStorage
    : sessionStorage;

  storage.setItem(
    "studentData",
    JSON.stringify({ ...student, role: "student" })
  );
};

export const clearStudentSession = () => {
  localStorage.removeItem("studentToken");
  localStorage.removeItem("studentData");
  sessionStorage.removeItem("studentToken");
  sessionStorage.removeItem("studentData");
};

export const resolveUploadUrl = (filePath) => {
  if (!filePath) return "";
  if (filePath.startsWith("http://") || filePath.startsWith("https://")) {
    return filePath;
  }
  const normalized = filePath.startsWith("/") ? filePath : `/${filePath}`;
  return `${SERVER_ORIGIN}${normalized}`;
};

export const getStudentIdentityId = (student) =>
  student?.id || student?._id || student?.studentId || "";

const getAuthConfig = (extra = {}) => ({
  ...extra,
  headers: {
    Authorization: `Bearer ${getStudentToken()}`,
    ...(extra.headers || {}),
  },
});

export const extractArray = (data, key) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.[key])) return data[key];
  if (Array.isArray(data?.data?.[key])) return data.data[key];
  if (Array.isArray(data?.data)) return data.data;
  return [];
};

const studentService = {
  async getProfile() {
    const res = await axios.get(`${API.student}/profile`, getAuthConfig());
    return res.data;
  },

  async getSubjects() {
    const res = await axios.get(`${API.student}/subjects`, getAuthConfig());
    return res.data;
  },

  async saveSubjects(selectedSubjects) {
    const res = await axios.put(
      `${API.student}/subjects`,
      { selectedSubjects },
      getAuthConfig()
    );
    return res.data;
  },

  async getAssignments() {
    const res = await axios.get(`${API.assignment}/student`, getAuthConfig());
    return res.data;
  },

  async getAssignmentDetail(assignmentId) {
    const res = await axios.get(
      `${API.assignment}/student/${assignmentId}`,
      getAuthConfig()
    );
    return res.data;
  },

  async getAssignmentSubmission(assignmentId) {
    try {
      const res = await axios.get(
        `${API.assignment}/student/${assignmentId}/submission`,
        getAuthConfig()
      );
      return res.data;
    } catch (err) {
      if (err.response?.status === 404) {
        return { success: true, submission: null };
      }
      throw err;
    }
  },

  async submitAssignment(assignmentId, formData) {
    const res = await axios.post(
      `${API.assignment}/${assignmentId}/submit`,
      formData,
      getAuthConfig()
    );
    return res.data;
  },

  async getResults() {
    const res = await axios.get(
      `${API.assignment}/student/results`,
      getAuthConfig()
    );
    return res.data;
  },

  async getAttendance() {
    const res = await axios.get(`${API.attendance}/student`, getAuthConfig());
    return res.data;
  },

  async getNotifications({ skip = 0, limit = 20, unreadOnly = false } = {}) {
    const res = await axios.get(
      `${API.notification}/student`,
      getAuthConfig({ params: { skip, limit, unreadOnly } })
    );
    return res.data;
  },

  async getUnreadNotificationCount() {
    const res = await axios.get(
      `${API.notification}/student/unread-count`,
      getAuthConfig()
    );
    return res.data;
  },

  async markNotificationRead(notificationId) {
    const res = await axios.put(
      `${API.notification}/student/${notificationId}/read`,
      {},
      getAuthConfig()
    );
    return res.data;
  },

  async markAllNotificationsRead() {
    const res = await axios.put(
      `${API.notification}/student/read-all`,
      {},
      getAuthConfig()
    );
    return res.data;
  },

  async getMessages() {
    const res = await axios.get(`${API.message}/student`, getAuthConfig());
    return res.data;
  },

  async markMessageRead(messageId) {
    const res = await axios.put(
      `${API.message}/${messageId}/read`,
      {},
      getAuthConfig()
    );
    return res.data;
  },

  async translateMessage(messageId, targetLanguage) {
    const res = await axios.post(
      `${API.message}/${messageId}/translate`,
      { targetLanguage },
      getAuthConfig()
    );
    return res.data;
  },

  async getAIAnalytics(studentId) {
    const res = await axios.get(
      `${API.ai}/student/${studentId}`,
      getAuthConfig()
    );
    return res.data;
  },
};

export default studentService;