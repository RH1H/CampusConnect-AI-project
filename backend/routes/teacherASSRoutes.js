
const express = require("express");
const router = express.Router();

const {
  registerTeacher,
  loginTeacher,
  getTeacherStudents,
} = require("../controllers/teacherController");

const {
  getMyAssignments,
} = require("../controllers/teacherAssignmentController");

const { protectTeacher } = require("../middleware/teacherAuth");

// Teacher registration
router.post("/register", registerTeacher);

// Teacher login
router.post("/login", loginTeacher);

// Get students assigned to logged-in teacher
router.get("/students", protectTeacher, getTeacherStudents);

// Get classes and subjects assigned to logged-in teacher
router.get(
  "/assignments/my-assignments",
  protectTeacher,
  getMyAssignments
);

module.exports = router;
