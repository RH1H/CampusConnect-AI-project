import axios from "axios";
import API from "../config/api";

export const getParentToken = () =>
  sessionStorage.getItem("parentToken") ||
  localStorage.getItem("parentToken");

export const getStoredParentData = () => {
  const raw =
    sessionStorage.getItem("parentData") ||
    localStorage.getItem("parentData");
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export const setStoredParentData = (parent) => {
  if (!parent) return;
  const serialized = JSON.stringify({ ...parent, role: "parent" });
  if (sessionStorage.getItem("parentToken")) {
    sessionStorage.setItem("parentData", serialized);
  }
  if (localStorage.getItem("parentToken")) {
    localStorage.setItem("parentData", serialized);
  }
};

export const clearParentSession = () => {
  localStorage.removeItem("parentToken");
  localStorage.removeItem("parentData");
  sessionStorage.removeItem("parentToken");
  sessionStorage.removeItem("parentData");
};

const getAuthConfig = (extra = {}) => ({
  ...extra,
  headers: {
    Authorization: `Bearer ${getParentToken()}`,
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

const parentService = {
  async getAttendance({ startDate, endDate } = {}) {
    const params = {};
    if (startDate) params.startDate = startDate;
    if (endDate) params.endDate = endDate;

    const res = await axios.get(
      `${API.parentAttendance}/`,
      getAuthConfig({ params })
    );
    return res.data;
  },

  async getMessages() {
    const res = await axios.get(`${API.message}/parent`, getAuthConfig());
    return res.data;
  },

  async sendMessageToTeacher(payload) {
    const res = await axios.post(
      `${API.message}/to-teacher`,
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

  async translateMessage(messageId, targetLanguage) {
    const res = await axios.post(
      `${API.message}/${messageId}/translate`,
      { targetLanguage },
      getAuthConfig()
    );
    return res.data;
  },

  async getNotifications({ skip = 0, limit = 20, unreadOnly = false } = {}) {
    const res = await axios.get(
      `${API.notification}/parent`,
      getAuthConfig({ params: { skip, limit, unreadOnly } })
    );
    return res.data;
  },

  async getUnreadNotificationCount() {
    const res = await axios.get(
      `${API.notification}/parent/unread-count`,
      getAuthConfig()
    );
    return res.data;
  },

  async markNotificationRead(notificationId) {
    const res = await axios.put(
      `${API.notification}/parent/${notificationId}/read`,
      {},
      getAuthConfig()
    );
    return res.data;
  },

  async markAllNotificationsRead() {
    const res = await axios.put(
      `${API.notification}/parent/read-all`,
      {},
      getAuthConfig()
    );
    return res.data;
  },

  async getMeetings() {
    const res = await axios.get(`${API.meeting}/parent`, getAuthConfig());
    return res.data;
  },

  async updateImprovementPlan(planId, updates) {
    const res = await axios.put(
      `${API.improvementPlan}/${planId}/parent`,
      updates,
      getAuthConfig()
    );
    return res.data;
  },
};

export default parentService;