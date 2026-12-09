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

  async downloadSubmissionAttachment(
    submissionId,
    fallbackName = "my-submission",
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

  async getStudyMaterials({
    subject,
    materialType,
    search,
    bookmarkedOnly,
    recentOnly,
  } = {}) {
    const params = {};
    if (subject && subject !== "all") params.subject = subject;
    if (materialType && materialType !== "all") {
      params.materialType = materialType;
    }
    if (search) params.search = search;
    if (bookmarkedOnly) params.bookmarkedOnly = "true";
    if (recentOnly) params.recentOnly = "true";

    const res = await axios.get(
      `${API.studyMaterial}/student`,
      getAuthConfig({ params })
    );
    return res.data;
  },

  async getBookmarkedStudyMaterials() {
    const res = await axios.get(
      `${API.studyMaterial}/student/bookmarks`,
      getAuthConfig()
    );
    return res.data;
  },

  async getStudyMaterialDetail(id) {
    const res = await axios.get(
      `${API.studyMaterial}/student/${id}`,
      getAuthConfig()
    );
    return res.data;
  },

  async addStudyMaterialBookmark(id) {
    const res = await axios.post(
      `${API.studyMaterial}/student/${id}/bookmark`,
      {},
      getAuthConfig()
    );
    return res.data;
  },

  async removeStudyMaterialBookmark(id) {
    const res = await axios.delete(
      `${API.studyMaterial}/student/${id}/bookmark`,
      getAuthConfig()
    );
    return res.data;
  },

  async fetchStudyMaterialPreviewBlob(id) {
    const res = await axios.get(
      `${API.studyMaterial}/student/${id}/preview`,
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
      `${API.studyMaterial}/student/${id}/download`,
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