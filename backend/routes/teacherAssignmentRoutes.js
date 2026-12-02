
const express = require("express");
const router = express.Router();

const {
  getActiveTeachers,
  createAssignment,
  getAssignments,
  getMyAssignments,
  getTeacherAssignedClasses,
} = require("../controllers/teacherAssignmentController");

const adminMiddleware = require("../middleware/adminMiddleware");
const { protectTeacher } = require("../middleware/teacherAuth");

// ADMIN ROUTES
router.get("/teachers", adminMiddleware, getActiveTeachers);
router.post("/", adminMiddleware, createAssignment);
router.get("/", adminMiddleware, getAssignments);

// TEACHER ROUTE
router.get("/my-assignments", protectTeacher, getMyAssignments);
router.get("/assigned-classes", protectTeacher, getTeacherAssignedClasses);

module.exports = router;
