import axios from "axios";
import API from "../config/api";

export const detectPortalRole = (pathname = "") => {
  if (pathname.startsWith("/teacher")) return "teacher";
  if (pathname.startsWith("/parent")) return "parent";
  if (pathname.startsWith("/student")) return "student";
  return "";
};

export const getPortalToken = (role) => {
  if (!role) return null;
  const key = `${role}Token`;
  return sessionStorage.getItem(key) || localStorage.getItem(key);
};

const getAuthConfig = (role, extra = {}) => {
  const token = getPortalToken(role);
  if (!token) {
    throw new Error("Please login to use the support assistant.");
  }
  return {
    ...extra,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(extra.headers || {}),
    },
  };
};

const chatbotService = {
  async getWelcome(role) {
    const res = await axios.get(
      `${API.chatbot}/welcome`,
      getAuthConfig(role)
    );
    return res.data;
  },

  async getHistory(role) {
    const res = await axios.get(
      `${API.chatbot}/history`,
      getAuthConfig(role)
    );
    return res.data;
  },

  async clearHistory(role) {
    const res = await axios.delete(
      `${API.chatbot}/history`,
      getAuthConfig(role)
    );
    return res.data;
  },

  async sendMessage(role, message) {
    const res = await axios.post(
      `${API.chatbot}/message`,
      { message },
      getAuthConfig(role)
    );
    return res.data;
  },

  async createSupportQuery(role, payload) {
    const res = await axios.post(
      `${API.supportQuery}`,
      payload,
      getAuthConfig(role)
    );
    return res.data;
  },

  async getMySupportQueries(role, status = "") {
    const params = status ? { status } : {};
    const res = await axios.get(
      `${API.supportQuery}/my`,
      getAuthConfig(role, { params })
    );
    return res.data;
  },

  async closeMySupportQuery(role, id) {
    const res = await axios.patch(
      `${API.supportQuery}/my/${id}/close`,
      {},
      getAuthConfig(role)
    );
    return res.data;
  },
};

export default chatbotService;