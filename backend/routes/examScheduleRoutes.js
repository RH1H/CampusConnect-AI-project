
const express = require("express");
const router = express.Router();

const {
  createExamSchedule,
  updateExamSchedule,
  cancelExamSchedule,
  getAdminExamSchedules,
  getTeacherExamSchedules,
  getStudentExamSchedules,
  getParentExamSchedules,
} = require("../controllers/examScheduleController");

const adminMiddleware = require("../middleware/adminMiddleware");
const { protectTeacher } = require("../middleware/teacherAuth");
const authStudent = require("../middleware/authStudent");
const verifyParent = require("../middleware/parentAuth");

// Admin routes
router.get("/admin", adminMiddleware, getAdminExamSchedules);
router.post("/admin", adminMiddleware, createExamSchedule);
router.put("/admin/:id", adminMiddleware, updateExamSchedule);
router.patch("/admin/:id/cancel", adminMiddleware, cancelExamSchedule);

// Role-specific portals
router.get("/teacher", protectTeacher, getTeacherExamSchedules);
router.get("/student", authStudent, getStudentExamSchedules);
router.get("/parent", verifyParent, getParentExamSchedules);

module.exports = router;