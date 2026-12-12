const express = require("express");
const router = express.Router();

const predictiveController = require("../controllers/predictiveController");
const adminMiddleware = require("../middleware/adminMiddleware");
const { protectTeacher } = require("../middleware/teacherAuth");
const authAnalyticsUser = require("../middleware/authAnalyticsUser");

router.get("/health", authAnalyticsUser, predictiveController.getHealth);
router.get("/student/:studentId", authAnalyticsUser, predictiveController.getStudentPrediction);
router.get("/class/:assignmentId", protectTeacher, predictiveController.getClassPrediction);
router.get("/institution", adminMiddleware, predictiveController.getInstitutionPrediction);
router.post("/generate", authAnalyticsUser, predictiveController.generatePrediction);
router.post("/what-if", authAnalyticsUser, predictiveController.whatIfPrediction);

// Teacher intervention suggestion & outcome tracking
router.get("/teacher/assignments", protectTeacher, predictiveController.getTeacherAssignmentsForPredictions);
router.post("/interventions/recommend", protectTeacher, predictiveController.recommendIntervention);
router.patch("/interventions/:id/review", protectTeacher, predictiveController.reviewSuggestedIntervention);

// Admin model training & evaluation registry
router.post("/admin/train", adminMiddleware, predictiveController.trainModels);
router.get("/admin/training-status", adminMiddleware, predictiveController.getTrainingStatus);
router.get("/admin/model-metrics", adminMiddleware, predictiveController.getModelMetrics);

module.exports = router;