
import axios from "axios";
import API from "../config/api";

const getAuthConfig = (role = "student") => {
  const token =
    sessionStorage.getItem(`${role}Token`) ||
    localStorage.getItem(`${role}Token`);
  return {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  };
};

const calendarExamService = {
  // Admin APIs
  async getAdminEvents(params) {
    const res = await axios.get(`${API.academicCalendar}/admin`, {
      ...getAuthConfig("admin"),
      params,
    });
    return res.data;
  },

  async createAdminEvent(payload) {
    const res = await axios.post(
      `${API.academicCalendar}/admin`,
      payload,
      getAuthConfig("admin")
    );
    return res.data;
  },

  async updateAdminEvent(id, payload) {
    const res = await axios.put(
      `${API.academicCalendar}/admin/${id}`,
      payload,
      getAuthConfig("admin")
    );
    return res.data;
  },

  async deleteAdminEvent(id) {
    const res = await axios.delete(
      `${API.academicCalendar}/admin/${id}`,
      getAuthConfig("admin")
    );
    return res.data;
  },

  async getAdminExams(params) {
    const res = await axios.get(`${API.examSchedule}/admin`, {
      ...getAuthConfig("admin"),
      params,
    });
    return res.data;
  },

  async createAdminExam(payload) {
    const res = await axios.post(
      `${API.examSchedule}/admin`,
      payload,
      getAuthConfig("admin")
    );
    return res.data;
  },

  async updateAdminExam(id, payload) {
    const res = await axios.put(
      `${API.examSchedule}/admin/${id}`,
      payload,
      getAuthConfig("admin")
    );
    return res.data;
  },

  async cancelAdminExam(id) {
    const res = await axios.patch(
      `${API.examSchedule}/admin/${id}/cancel`,
      {},
      getAuthConfig("admin")
    );
    return res.data;
  },

  // Teacher APIs
  async getTeacherCalendar(params) {
    const res = await axios.get(`${API.academicCalendar}/teacher`, {
      ...getAuthConfig("teacher"),
      params,
    });
    return res.data;
  },

  async getTeacherExams() {
    const res = await axios.get(
      `${API.examSchedule}/teacher`,
      getAuthConfig("teacher")
    );
    return res.data;
  },

  // Student APIs
  async getStudentCalendar(params) {
    const res = await axios.get(`${API.academicCalendar}/student`, {
      ...getAuthConfig("student"),
      params,
    });
    return res.data;
  },

  async getStudentExams() {
    const res = await axios.get(
      `${API.examSchedule}/student`,
      getAuthConfig("student")
    );
    return res.data;
  },

  // Parent APIs
  async getParentCalendar(params) {
    const res = await axios.get(`${API.academicCalendar}/parent`, {
      ...getAuthConfig("parent"),
      params,
    });
    return res.data;
  },

  async getParentExams() {
    const res = await axios.get(
      `${API.examSchedule}/parent`,
      getAuthConfig("parent")
    );
    return res.data;
  },
};

export default calendarExamService;