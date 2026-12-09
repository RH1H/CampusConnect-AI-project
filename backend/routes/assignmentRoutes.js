const express = require("express");
const router = express.Router();

const {
  createAssignment,
  getTeacherAssignments,
  getAssignmentSubmissions,
  getAssignmentStudents,
  getSubmissionById,
  getStudentAssignments,
  getStudentAssignmentDetails,
  getStudentAssignmentSubmission,
  getAssignment,
  submitAssignment,
  reviewSubmission,
  downloadSubmissionFile,
  getStudentResults,
} = require("../controllers/assignmentController");

const authStudent = require("../middleware/authStudent");
const { protectTeacher } = require("../middleware/teacherAuth");
const { assignmentUploadMiddleware } = require("../middleware/assignmentUpload");

// ==========================================
// STUDENT ROUTES (before dynamic /:id)
// ==========================================

router.get("/student", authStudent, getStudentAssignments);
router.get("/student/results", authStudent, getStudentResults);
router.get(
  "/student/:assignmentId/submission",
  authStudent,
  getStudentAssignmentSubmission
);
router.get("/student/:assignmentId", authStudent, getStudentAssignmentDetails);

// ==========================================
// TEACHER STATIC ROUTES (before dynamic /:id)
// ==========================================

router.get("/teacher", protectTeacher, getTeacherAssignments);
router.get("/teacher/:id/students", protectTeacher, getAssignmentStudents);

// ==========================================
// SUBMISSION ROUTES (before dynamic /:id)
// ==========================================

router.get("/submissions/:submissionId/file", downloadSubmissionFile);
router.get("/submissions/:submissionId", protectTeacher, getSubmissionById);
router.patch(
  "/submissions/:submissionId/review",
  protectTeacher,
  reviewSubmission
);

// ==========================================
// ASSIGNMENT COLLECTION & DYNAMIC ROUTES
// ==========================================

router.post("/", protectTeacher, createAssignment);

router.post(
  "/:assignmentId/submit",
  authStudent,
  assignmentUploadMiddleware,
  submitAssignment
);

router.get(
  "/:assignmentId/submissions",
  protectTeacher,
  getAssignmentSubmissions
);

router.get(
  "/:assignmentId/roster",
  protectTeacher,
  getAssignmentStudents
);

router.put(
  "/:id/submissions/:submissionId/grade",
  protectTeacher,
  reviewSubmission
);

// Keep generic :id route LAST
router.get("/:id", protectTeacher, getAssignment);

module.exports = router;