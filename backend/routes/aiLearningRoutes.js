const express = require("express");
const rateLimit = require("express-rate-limit");

const { requireLearningRoles } = require("../middleware/authLearningUser");
const {
  askQuestion,
  searchDocuments,
  summarizeDocument,
  explainConcept,
  generateExamPrep,
  generateQuiz,
  getQuizzes,
  getQuizById,
  submitQuiz,
  publishQuiz,
  generateFlashcards,
  getFlashcardSets,
  toggleFlashcardLearned,
  deleteFlashcardSet,
  getConversations,
  getConversationById,
  deleteConversation,
  getAdminLearningAnalytics,
  getAdminLearningSettings,
  updateAdminLearningSettings,
} = require("../controllers/aiLearningController");

const router = express.Router();

const aiLearningLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 45,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `${req.learningUser.role}:${req.learningUser.id}`,
  message: {
    success: false,
    message: "Too many AI learning requests. Please wait a few minutes.",
  },
});

// ==========================================
// ADMIN ANALYTICS & SETTINGS ROUTES
// ==========================================
router.get(
  "/admin/analytics",
  ...requireLearningRoles("admin"),
  getAdminLearningAnalytics
);
router.get(
  "/admin/settings",
  ...requireLearningRoles("admin"),
  getAdminLearningSettings
);
router.patch(
  "/admin/settings",
  ...requireLearningRoles("admin"),
  updateAdminLearningSettings
);

// ==========================================
// STUDENT & TEACHER AI LEARNING ROUTES
// ==========================================
const studentOrTeacher = requireLearningRoles("student", "teacher");

// Core RAG & Advanced Learning Modes
router.post("/ask", ...studentOrTeacher, aiLearningLimiter, askQuestion);
router.post("/search", ...studentOrTeacher, aiLearningLimiter, searchDocuments);
router.post("/summarize", ...studentOrTeacher, aiLearningLimiter, summarizeDocument);
router.post("/explain", ...studentOrTeacher, aiLearningLimiter, explainConcept);
router.post("/exam-preparation", ...studentOrTeacher, aiLearningLimiter, generateExamPrep);

// Quiz Generator, Review/Publish & Submission
router.post("/generate-quiz", ...studentOrTeacher, aiLearningLimiter, generateQuiz);
router.get("/quizzes", ...studentOrTeacher, getQuizzes);
router.get("/quiz/:id", ...studentOrTeacher, getQuizById);
router.post(
  "/quiz/:id/submit",
  ...requireLearningRoles("student"),
  submitQuiz
);
router.patch(
  "/quiz/:id/publish",
  ...requireLearningRoles("teacher"),
  publishQuiz
);

// Flashcards
router.post(
  "/generate-flashcards",
  ...studentOrTeacher,
  aiLearningLimiter,
  generateFlashcards
);
router.get("/flashcards", ...studentOrTeacher, getFlashcardSets);
router.patch(
  "/flashcards/:id/cards/:cardIndex",
  ...studentOrTeacher,
  toggleFlashcardLearned
);
router.delete("/flashcards/:id", ...studentOrTeacher, deleteFlashcardSet);

// Conversation History
router.get("/conversations", ...studentOrTeacher, getConversations);
router.get("/conversations/:id", ...studentOrTeacher, getConversationById);
router.delete("/conversations/:id", ...studentOrTeacher, deleteConversation);

module.exports = router;