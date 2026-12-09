const express = require("express");
const rateLimit = require("express-rate-limit");
const router = express.Router();

const {
  getMyStudentAnalytics,
  getParentChildAnalytics,
  getStudentAnalyticsById,
  getTeacherStudentsAnalytics,
  getAdminOverview,
  exportAdminAnalyticsCsv,
  generateRecommendationsEndpoint,
  getRiskAssessmentsScoped,
  runRiskAssessmentEvaluation,
  getAnalyticsSettingsEndpoint,
  updateAnalyticsSettingsEndpoint,
} = require("../controllers/analyticsController");

const adminMiddleware = require("../middleware/adminMiddleware");
const { protectTeacher } = require("../middleware/teacherAuth");
const authStudent = require("../middleware/authStudent");
const verifyParent = require("../middleware/parentAuth");
const authAnalyticsUser = require("../middleware/authAnalyticsUser");

// Rate limit AI recommendation requests per authenticated user (20 requests / 15 mins)
const aiRecommendationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) =>
    req.analyticsUser?.id ? `${req.analyticsUser.role}:${req.analyticsUser.id}` : "anon",
  message: {
    success: false,
    message: "Too many AI recommendation requests. Please wait a few minutes.",
  },
});

// Admin institutional analytics & configurable thresholds
router.get("/admin/overview", adminMiddleware, getAdminOverview);
router.get("/export", adminMiddleware, exportAdminAnalyticsCsv);
router.get("/settings", adminMiddleware, getAnalyticsSettingsEndpoint);
router.put("/settings", adminMiddleware, updateAnalyticsSettingsEndpoint);

// Teacher assigned students analytics
router.get("/teacher/students", protectTeacher, getTeacherStudentsAnalytics);

// Student own analytics
router.get("/student/me", authStudent, getMyStudentAnalytics);

// Parent verified linked child analytics
router.get("/parent/child", verifyParent, getParentChildAnalytics);

// Multi-role shared routes (strict ownership & role isolation enforced)
router.get("/risk-assessment", authAnalyticsUser, getRiskAssessmentsScoped);
router.post("/risk-assessment/run", authAnalyticsUser, runRiskAssessmentEvaluation);
router.post(
  "/recommendations",
  authAnalyticsUser,
  aiRecommendationLimiter,
  generateRecommendationsEndpoint
);

// Keep dynamic :studentId route LAST
router.get("/student/:studentId", authAnalyticsUser, getStudentAnalyticsById);

module.exports = router;