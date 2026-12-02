const express = require("express");
const router = express.Router();

const {
  registerTeacher,
  loginTeacher,
  getTeacherProfile,
  updateTeacherProfile,
  getTeacherStudents,
  getTeacherAnnouncements,
  createTeacherAnnouncement,
  updateTeacherAnnouncement,
  deleteTeacherAnnouncement,
} = require("../controllers/teacherController");

const { protectTeacher } = require("../middleware/teacherAuth");

// Public auth routes
router.post("/register", registerTeacher);
router.post("/login", loginTeacher);

// Protected teacher routes
router.get("/profile", protectTeacher, getTeacherProfile);
router.put("/profile", protectTeacher, updateTeacherProfile);

router.get("/students", protectTeacher, getTeacherStudents);

router.get("/announcements", protectTeacher, getTeacherAnnouncements);
router.post("/announcements", protectTeacher, createTeacherAnnouncement);
router.put("/announcements/:id", protectTeacher, updateTeacherAnnouncement);
router.delete("/announcements/:id", protectTeacher, deleteTeacherAnnouncement);

module.exports = router;