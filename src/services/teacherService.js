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

const extractFilenameFromDisposition = (
  disposition,
  fallback = "attachment"
) => {
  if (!disposition || typeof disposition !== "string") return fallback;
  const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim());
    } catch {
      // fall through
    }
  }
  const asciiMatch = disposition.match(/filename="?([^";]+)"?/i);
  if (asciiMatch?.[1]) {
    return asciiMatch[1].trim();
  }
  return fallback;
};

export const parseBlobErrorMessage = async (
  error,
  fallback = "Unable to process file request."
) => {
  if (error?.response?.data instanceof Blob) {
    try {
      const text = await error.response.data.text();
      const parsed = JSON.parse(text);
      if (parsed?.message) return parsed.message;
    } catch {
      // ignore non-JSON blob errors
    }
  }
  return error?.response?.data?.message || error?.message || fallback;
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

  // =====================================
  // ASSIGNMENTS & SUBMISSIONS
  // =====================================

  async getTeacherAssignments(params = {}) {
    const res = await axios.get(
      `${API.assignment}/teacher`,
      getAuthConfig({ params })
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
      `${API.assignment}/${assignmentId}/roster`,
      getAuthConfig()
    );
    return res.data;
  },

  async getAssignmentRoster(assignmentId) {
    const res = await axios.get(
      `${API.assignment}/${assignmentId}/roster`,
      getAuthConfig()
    );
    return res.data;
  },

  async getAssignmentSubmissions(assignmentId, filter = "all") {
    const params = filter && filter !== "all" ? { filter } : {};
    const res = await axios.get(
      `${API.assignment}/${assignmentId}/submissions`,
      getAuthConfig({ params })
    );
    return res.data;
  },

  async getSubmissionDetail(submissionId) {
    const res = await axios.get(
      `${API.assignment}/submissions/${submissionId}`,
      getAuthConfig()
    );
    return res.data;
  },

  async reviewSubmission(submissionId, payload) {
    const res = await axios.patch(
      `${API.assignment}/submissions/${submissionId}/review`,
      payload,
      getAuthConfig()
    );
    return res.data;
  },

  async downloadSubmissionAttachment(
    submissionId,
    fallbackName = "submission-attachment",
    { preview = false } = {}
  ) {
    const res = await axios.get(
      `${API.assignment}/submissions/${submissionId}/file`,
      getAuthConfig({
        params: preview ? { preview: "true" } : {},
        responseType: "blob",
      })
    );
    const fileName = extractFilenameFromDisposition(
      res.headers?.["content-disposition"],
      fallbackName
    );
    const blobUrl = window.URL.createObjectURL(res.data);

    if (preview) {
      window.open(blobUrl, "_blank", "noopener,noreferrer");
      setTimeout(() => window.URL.revokeObjectURL(blobUrl), 60000);
      return { fileName };
    }

    const anchor = document.createElement("a");
    anchor.href = blobUrl;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.URL.revokeObjectURL(blobUrl);
    return { fileName };
  },

  // =====================================
  // STUDY MATERIALS
  // =====================================

  async getStudyMaterialAssignedClasses() {
    const res = await axios.get(
      `${API.studyMaterial}/teacher/assigned-classes`,
      getAuthConfig()
    );
    return res.data;
  },

  async getStudyMaterials({
    search,
    subject,
    materialType,
    teacherAssignment,
    status,
  } = {}) {
    const params = {};
    if (search) params.search = search;
    if (subject && subject !== "all") params.subject = subject;
    if (materialType && materialType !== "all") {
      params.materialType = materialType;
    }
    if (teacherAssignment) params.teacherAssignment = teacherAssignment;
    if (status) params.status = status;

    const res = await axios.get(
      `${API.studyMaterial}/teacher`,
      getAuthConfig({ params })
    );
    return res.data;
  },

  async getStudyMaterialStats() {
    const res = await axios.get(
      `${API.studyMaterial}/teacher/stats`,
      getAuthConfig()
    );
    return res.data;
  },

  async uploadStudyMaterial(formData, onUploadProgress) {
    const res = await axios.post(
      `${API.studyMaterial}/teacher`,
      formData,
      getAuthConfig({
        onUploadProgress,
      })
    );
    return res.data;
  },

  async updateStudyMaterial(id, payload) {
    const res = await axios.put(
      `${API.studyMaterial}/teacher/${id}`,
      payload,
      getAuthConfig()
    );
    return res.data;
  },

  async replaceStudyMaterialFile(id, formData, onUploadProgress) {
    const res = await axios.put(
      `${API.studyMaterial}/teacher/${id}/file`,
      formData,
      getAuthConfig({
        onUploadProgress,
      })
    );
    return res.data;
  },

  async deleteStudyMaterial(id) {
    const res = await axios.delete(
      `${API.studyMaterial}/teacher/${id}`,
      getAuthConfig()
    );
    return res.data;
  },

  async fetchStudyMaterialPreviewBlob(id) {
    const res = await axios.get(
      `${API.studyMaterial}/teacher/${id}/preview`,
      getAuthConfig({ responseType: "blob" })
    );
    return {
      blob: res.data,
      contentType:
        res.headers?.["content-type"] || res.data?.type || "application/pdf",
    };
  },

  async downloadStudyMaterialFile(id, fallbackName = "study-material") {
    const res = await axios.get(
      `${API.studyMaterial}/teacher/${id}/download`,
      getAuthConfig({ responseType: "blob" })
    );
    const fileName = extractFilenameFromDisposition(
      res.headers?.["content-disposition"],
      fallbackName
    );
    const blobUrl = window.URL.createObjectURL(res.data);
    const anchor = document.createElement("a");
    anchor.href = blobUrl;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.URL.revokeObjectURL(blobUrl);
    return { fileName };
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