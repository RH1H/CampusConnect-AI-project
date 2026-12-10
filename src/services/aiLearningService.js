import axios from "axios";
import API from "../config/api";

export const getLearningRoleToken = (role = "student") => {
  const key = `${role}Token`;
  return sessionStorage.getItem(key) || localStorage.getItem(key) || "";
};

const getAuthConfig = (role = "student", extra = {}) => {
  const token = getLearningRoleToken(role);
  if (!token) {
    throw new Error(`Authentication required for ${role} portal.`);
  }
  return {
    ...extra,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(extra.headers || {}),
    },
  };
};

const aiLearningService = {
  // ==========================================
  // DOCUMENT MANAGEMENT
  // ==========================================
  async uploadDocument(role, formData, onUploadProgress) {
    const res = await axios.post(
      `${API.learning}/documents/upload`,
      formData,
      getAuthConfig(role, { onUploadProgress })
    );
    return res.data;
  },

  async getAvailableMaterials(role) {
    const res = await axios.get(
      `${API.learning}/documents/available-materials`,
      getAuthConfig(role)
    );
    return res.data;
  },

  async importStudyMaterial(role, studyMaterialId) {
    const res = await axios.post(
      `${API.learning}/documents/import-material`,
      { studyMaterialId },
      getAuthConfig(role)
    );
    return res.data;
  },

  async getDocuments(role, params = {}) {
    const res = await axios.get(
      `${API.learning}/documents`,
      getAuthConfig(role, { params })
    );
    return res.data;
  },

  async getDocumentById(role, id) {
    const res = await axios.get(
      `${API.learning}/documents/${id}`,
      getAuthConfig(role)
    );
    return res.data;
  },

  async getDocumentStatus(role, id) {
    const res = await axios.get(
      `${API.learning}/documents/${id}/status`,
      getAuthConfig(role)
    );
    return res.data;
  },

  async reprocessDocument(role, id) {
    const res = await axios.post(
      `${API.learning}/documents/${id}/reprocess`,
      {},
      getAuthConfig(role)
    );
    return res.data;
  },

  async deleteDocument(role, id) {
    const res = await axios.delete(
      `${API.learning}/documents/${id}`,
      getAuthConfig(role)
    );
    return res.data;
  },

  async fetchDocumentPreviewBlob(role, id) {
    const res = await axios.get(
      `${API.learning}/documents/${id}/file`,
      getAuthConfig(role, {
        params: { preview: "true" },
        responseType: "blob",
      })
    );
    return {
      blob: res.data,
      contentType:
        res.headers?.["content-type"] || res.data?.type || "application/pdf",
    };
  },

  // ==========================================
  // RAG Q&A, SEARCH, SUMMARIZE, EXPLAIN, EXAM PREP
  // ==========================================
  async askQuestion(role, payload) {
    const res = await axios.post(
      `${API.learning}/ask`,
      payload,
      getAuthConfig(role)
    );
    return res.data;
  },

  async semanticSearch(role, payload) {
    const res = await axios.post(
      `${API.learning}/search`,
      payload,
      getAuthConfig(role)
    );
    return res.data;
  },

  async summarizeDocuments(role, payload) {
    const res = await axios.post(
      `${API.learning}/summarize`,
      payload,
      getAuthConfig(role)
    );
    return res.data;
  },

  async explainConcept(role, payload) {
    const res = await axios.post(
      `${API.learning}/explain`,
      payload,
      getAuthConfig(role)
    );
    return res.data;
  },

  async generateExamPrep(role, payload) {
    const res = await axios.post(
      `${API.learning}/exam-preparation`,
      payload,
      getAuthConfig(role)
    );
    return res.data;
  },

  // ==========================================
  // QUIZZES
  // ==========================================
  async generateQuiz(role, payload) {
    const res = await axios.post(
      `${API.learning}/generate-quiz`,
      payload,
      getAuthConfig(role)
    );
    return res.data;
  },

  async getQuizzes(role) {
    const res = await axios.get(
      `${API.learning}/quizzes`,
      getAuthConfig(role)
    );
    return res.data;
  },

  async getQuizById(role, quizId) {
    const res = await axios.get(
      `${API.learning}/quiz/${quizId}`,
      getAuthConfig(role)
    );
    return res.data;
  },

  async submitQuiz(quizId, answers) {
    const res = await axios.post(
      `${API.learning}/quiz/${quizId}/submit`,
      { answers },
      getAuthConfig("student")
    );
    return res.data;
  },

  async publishQuiz(quizId, payload) {
    const res = await axios.patch(
      `${API.learning}/quiz/${quizId}/publish`,
      payload,
      getAuthConfig("teacher")
    );
    return res.data;
  },

  // ==========================================
  // FLASHCARDS
  // ==========================================
  async generateFlashcards(role, payload) {
    const res = await axios.post(
      `${API.learning}/generate-flashcards`,
      payload,
      getAuthConfig(role)
    );
    return res.data;
  },

  async getFlashcardSets(role) {
    const res = await axios.get(
      `${API.learning}/flashcards`,
      getAuthConfig(role)
    );
    return res.data;
  },

  async toggleFlashcardLearned(role, setId, cardIndex, learned) {
    const res = await axios.patch(
      `${API.learning}/flashcards/${setId}/cards/${cardIndex}`,
      { learned },
      getAuthConfig(role)
    );
    return res.data;
  },

  async deleteFlashcardSet(role, setId) {
    const res = await axios.delete(
      `${API.learning}/flashcards/${setId}`,
      getAuthConfig(role)
    );
    return res.data;
  },

  // ==========================================
  // CONVERSATIONS
  // ==========================================
  async getConversations(role, params = {}) {
    const res = await axios.get(
      `${API.learning}/conversations`,
      getAuthConfig(role, { params })
    );
    return res.data;
  },

  async getConversationById(role, id) {
    const res = await axios.get(
      `${API.learning}/conversations/${id}`,
      getAuthConfig(role)
    );
    return res.data;
  },

  async deleteConversation(role, id) {
    const res = await axios.delete(
      `${API.learning}/conversations/${id}`,
      getAuthConfig(role)
    );
    return res.data;
  },

  // ==========================================
  // ADMIN ANALYTICS & SETTINGS
  // ==========================================
  async getAdminAnalytics(institutionCode = "") {
    const params = institutionCode ? { institutionCode } : {};
    const res = await axios.get(
      `${API.learning}/admin/analytics`,
      getAuthConfig("admin", { params })
    );
    return res.data;
  },

  async getAdminSettings(institutionCode = "") {
    const params = institutionCode ? { institutionCode } : {};
    const res = await axios.get(
      `${API.learning}/admin/settings`,
      getAuthConfig("admin", { params })
    );
    return res.data;
  },

  async updateAdminSettings(payload) {
    const res = await axios.patch(
      `${API.learning}/admin/settings`,
      payload,
      getAuthConfig("admin")
    );
    return res.data;
  },
};

export default aiLearningService;