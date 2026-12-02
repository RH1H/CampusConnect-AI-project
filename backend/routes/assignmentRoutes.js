
const express = require("express");
const router = express.Router();

const {
  createAssignment,
  getTeacherAssignments,
  getStudentAssignments,
  getStudentAssignmentDetails,
  getStudentAssignmentSubmission,
  getAssignment,
  getAssignmentStudents,
  submitAssignment,
  gradeSubmission,
  getStudentResults,
} = require("../controllers/assignmentController");

const authStudent = require("../middleware/authStudent");
const { protectTeacher } = require("../middleware/teacherAuth");
const upload = require("../middleware/upload");

// ==========================================
// STUDENT ROUTES
// Keep these BEFORE the generic /:id route
// ==========================================

router.get("/student", authStudent, getStudentAssignments);

router.get(
  "/student/results",
  authStudent,
  getStudentResults
);

router.get(
  "/student/:assignmentId/submission",
  authStudent,
  getStudentAssignmentSubmission
);

router.get(
  "/student/:assignmentId",
  authStudent,
  getStudentAssignmentDetails
);

router.post(
  "/:id/submit",
  authStudent,
  upload.single("file"),
  submitAssignment
);

// ==========================================
// TEACHER ROUTES
// ==========================================

router.post("/", protectTeacher, createAssignment);

router.get(
  "/teacher",
  protectTeacher,
  getTeacherAssignments
);

router.get(
  "/teacher/:id/students",
  protectTeacher,
  getAssignmentStudents
);

router.put(
  "/:id/submissions/:submissionId/grade",
  protectTeacher,
  gradeSubmission
);

// Keep this generic route LAST
router.get(
  "/:id",
  protectTeacher,
  getAssignment
);

module.exports = router;
