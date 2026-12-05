
const express = require("express");
const router = express.Router();

const {
  createAcademicEvent,
  updateAcademicEvent,
  deleteAcademicEvent,
  getAdminEvents,
  getTeacherCalendarEvents,
  getStudentCalendarEvents,
  getParentCalendarEvents,
} = require("../controllers/academicCalendarController");

const adminMiddleware = require("../middleware/adminMiddleware");
const { protectTeacher } = require("../middleware/teacherAuth");
const authStudent = require("../middleware/authStudent");
const verifyParent = require("../middleware/parentAuth");

// Admin routes
router.get("/admin", adminMiddleware, getAdminEvents);
router.post("/admin", adminMiddleware, createAcademicEvent);
router.put("/admin/:id", adminMiddleware, updateAcademicEvent);
router.delete("/admin/:id", adminMiddleware, deleteAcademicEvent);

// Role-specific portals
router.get("/teacher", protectTeacher, getTeacherCalendarEvents);
router.get("/student", authStudent, getStudentCalendarEvents);
router.get("/parent", verifyParent, getParentCalendarEvents);

module.exports = router;