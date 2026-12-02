
const express = require("express");
const router = express.Router();

const {
  getAssignmentStudents,
  getAttendance,
  saveAttendance,
  getStudentAttendance,
} = require("../controllers/attendanceController");

const { protectTeacher } = require("../middleware/teacherAuth");
const authStudent = require("../middleware/authStudent");

// STUDENT ROUTE
// Students can view their own attendance.
router.get("/student", authStudent, getStudentAttendance);

// TEACHER ROUTES
// All routes below require teacher authentication.
router.use(protectTeacher);

// Get attendance for an assignment and date.
router.get("/", getAttendance);

// Get students registered for an assigned subject.
router.get(
  "/assignment/:assignmentId/students",
  getAssignmentStudents
);

// Save attendance for the first time.
router.post("/", saveAttendance);

module.exports = router;
