
const express = require("express");
const rateLimit = require("express-rate-limit");

const { requireLearningRoles } = require("../middleware/authLearningUser");
const { learningUploadMiddleware } = require("../middleware/learningUpload");
const {
  uploadLearningDocument,
  importStudyMaterial,
  getAvailableStudyMaterials,
  getLearningDocuments,
  getLearningDocumentById,
  getLearningDocumentStatus,
  reprocessLearningDocument,
  streamLearningDocumentFile,
  deleteLearningDocument,
} = require("../controllers/learningDocumentController");

const router = express.Router();

const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `${req.learningUser.role}:${req.learningUser.id}`,
  message: {
    success: false,
    message: "Too many document uploads/reprocess requests. Please wait a few minutes.",
  },
});

// Student & Teacher document operations
router.use(...requireLearningRoles("student", "teacher"));

// Keep static paths BEFORE /:id routes
router.get("/available-materials", getAvailableStudyMaterials);
router.post(
  "/upload",
  uploadLimiter,
  learningUploadMiddleware,
  uploadLearningDocument
);
router.post("/import-material", uploadLimiter, importStudyMaterial);

router.get("/", getLearningDocuments);
router.get("/:id/status", getLearningDocumentStatus);
router.get("/:id/file", streamLearningDocumentFile);
router.post("/:id/reprocess", uploadLimiter, reprocessLearningDocument);
router.get("/:id", getLearningDocumentById);
router.delete("/:id", deleteLearningDocument);

module.exports = router;