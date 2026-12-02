import axios from "axios";
import API from "../config/api";

export const getTeacherToken = () =>
  sessionStorage.getItem("teacherToken") ||
  localStorage.getItem("teacherToken");

export const getStoredTeacherData = () => {
  const raw =
    sessionStorage.getItem("teacherData") ||
    localStorage.getItem("teacherData");
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export const setStoredTeacherData = (teacher) => {
  if (!teacher) return;
  const serialized = JSON.stringify({ ...teacher, role: "teacher" });
  if (sessionStorage.getItem("teacherToken")) {
    sessionStorage.setItem("teacherData", serialized);
  }
  if (localStorage.getItem("teacherToken")) {
    localStorage.setItem("teacherData", serialized);
  }
};

export const clearTeacherSession = () => {
  localStorage.removeItem("teacherToken");
  localStorage.removeItem("teacherData");
  sessionStorage.removeItem("teacherToken");
  sessionStorage.removeItem("teacherData");
};

const getAuthConfig = (extra = {}) => ({
  ...extra,
  headers: {
    Authorization: `Bearer ${getTeacherToken()}`,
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

const teacherService = {
  async getProfile() {
    const res = await axios.get(`${API.teacher}/profile`, getAuthConfig());
    return res.data;
  },

  async updateProfile(payload) {
    const res = await axios.put(
      `${API.teacher}/profile`,
      payload,
      getAuthConfig({ headers: { "Content-Type": "application/json" } })
    );
    return res.data;
  },

  async getMyAssignedClasses() {
    const res = await axios.get(
      `${API.teacherAssignments}/my-assignments`,
      getAuthConfig()
    );
    return res.data;
  },

  async getAssignedClassesGrouped() {
    const res = await axios.get(
      `${API.teacherAssignments}/assigned-classes`,
      getAuthConfig()
    );
    return res.data;
  },

  async getStudents() {
    const res = await axios.get(`${API.teacher}/students`, getAuthConfig());
    return res.data;
  },

  async getAttendanceStudents(assignmentId) {
    const res = await axios.get(
      `${API.teacherAttendance}/assignment/${assignmentId}/students`,
      getAuthConfig()
    );
    return res.data;
  },

  async getAttendance(assignmentId, date) {
    const res = await axios.get(
      `${API.teacherAttendance}`,
      getAuthConfig({ params: { assignmentId, date } })
    );
    return res.data;
  },

  async saveAttendance(payload) {
    const res = await axios.post(
      `${API.teacherAttendance}`,
      payload,
      getAuthConfig()
    );
    return res.data;
  },

  async getTeacherAssignments() {
    const res = await axios.get(
      `${API.assignment}/teacher`,
      getAuthConfig()
    );
    return res.data;
  },

  async createAssignment(payload) {
    const res = await axios.post(
      `${API.assignment}`,
      payload,
      getAuthConfig()
    );
    return res.data;
  },

  async getAssignmentStudents(assignmentId) {
    const res = await axios.get(
      `${API.assignment}/teacher/${assignmentId}/students`,
      getAuthConfig()
    );
    return res.data;
  },

  async getAnnouncements() {
    const res = await axios.get(
      `${API.teacher}/announcements`,
      getAuthConfig()
    );
    return res.data;
  },
  async createAnnouncement(payload) {
    const res = await axios.post(
      `${API.teacher}/announcements`,
      payload,
      getAuthConfig()
    );
    return res.data;
  },

  async updateAnnouncement(id, payload) {
    const res = await axios.put(
      `${API.teacher}/announcements/${id}`,
      payload,
      getAuthConfig()
    );
    return res.data;
  },

  async deleteAnnouncement(id) {
    const res = await axios.delete(
      `${API.teacher}/announcements/${id}`,
      getAuthConfig()
    );
    return res.data;
  },

  async getMessages() {
    const res = await axios.get(`${API.message}/teacher`, getAuthConfig());
    return res.data;
  },

  async sendMessageToStudent(payload) {
    const res = await axios.post(
      `${API.message}/to-student`,
      payload,
      getAuthConfig()
    );
    return res.data;
  },

  async sendMessageToParent(payload) {
    const res = await axios.post(
      `${API.message}/to-parent`,
      payload,
      getAuthConfig()
    );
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

  async getRiskAssessments() {
    const res = await axios.get(
      `${API.ai}/risk-assessment`,
      getAuthConfig()
    );
    return res.data;
  },

  async getUnreadNotificationCount() {
    const res = await axios.get(
      `${API.notification}/teacher/unread-count`,
      getAuthConfig()
    );
    return res.data;
  },
};

export default teacherService;