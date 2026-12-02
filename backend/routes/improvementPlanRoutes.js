const express = require("express");
const router = express.Router();

const {
  getOrCreatePlan,
  getPlan,
  updatePlan,
  addComment,
  generateAIRecommendations,
  getPlansByInstitution,
} = require("../controllers/improvementPlanController");

const authStudent = require("../middleware/authStudent");
const { protectTeacher } = require("../middleware/teacherAuth");
const verifyParent = require("../middleware/parentAuth");

// Get or create plan for student (student, teacher, or parent can access)
router.get("/student/:studentId", authStudent, getOrCreatePlan);

// Get plan by student
router.get("/:studentId", authStudent, getPlan);

// Update plan (teacher or parent can update)
router.put("/:id", protectTeacher, updatePlan);
router.put("/:id/parent", verifyParent, updatePlan);

// Add comment
router.post("/:id/comments", protectTeacher, addComment);

// Generate AI recommendations
router.get("/:studentId/recommendations", authStudent, generateAIRecommendations);

// Get plans by institution (admin view)
router.get("/institution/:institutionCode", protectTeacher, getPlansByInstitution);

module.exports = router;