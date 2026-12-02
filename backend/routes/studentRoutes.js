
const express = require("express");
const router = express.Router();

const upload = require("../middleware/upload");
const authStudent = require("../middleware/authStudent");

const {
  registerStudent,
  loginStudent,
  getStudentProfile,
  getStudentSubjects,
  saveStudentSubjects
} = require("../controllers/studentController");

// Student registration
router.post(
  "/register",
  upload.single("profilePicture"),
  registerStudent
);

// Student login
router.post("/login", loginStudent);

// Fetch logged-in student's profile
router.get("/profile", authStudent, getStudentProfile);

// Student subject management
router.get("/subjects", authStudent, getStudentSubjects);
router.put("/subjects", authStudent, saveStudentSubjects);

module.exports = router;
