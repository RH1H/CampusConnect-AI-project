const express = require("express");
const router = express.Router();

const {
  getStudentAnalytics,
  getStudentsWithRiskAssessment,
  updateRiskAssessments,
  getPlatformAnalytics,
} = require("../controllers/aiController");

const authStudent = require("../middleware/authStudent");
const { protectTeacher } = require("../middleware/teacherAuth");
const adminMiddleware = require("../middleware/adminMiddleware");

// Get student analytics (student, teacher, or parent access)
router.get("/student/:studentId", authStudent, getStudentAnalytics);

// Get students with risk assessment (teacher or admin)
router.get("/risk-assessment", protectTeacher, getStudentsWithRiskAssessment);

// Update risk assessments (admin only)
router.post("/update-risk-assessments", adminMiddleware, updateRiskAssessments);

// Get platform analytics (super admin only)
router.get("/platform", adminMiddleware, getPlatformAnalytics);

module.exports = router;