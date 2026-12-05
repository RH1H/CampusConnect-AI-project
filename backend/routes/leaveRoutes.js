
const express = require("express");
const router = express.Router();

const {
  leaveDocumentUploadMiddleware,
  applyStudentLeave,
  getStudentLeaves,
  cancelStudentLeave,
  getParentLeaves,
  applyParentLeave,
  cancelParentLeave,
  getTeacherLeaveRequests,
  reviewLeaveRequest,
  getAdminLeaves,
  exportAdminLeavesCsv,
  streamSupportingDocument,
} = require("../controllers/leaveController");

const authStudent = require("../middleware/authStudent");
const { protectTeacher } = require("../middleware/teacherAuth");
const verifyParent = require("../middleware/parentAuth");
const adminMiddleware = require("../middleware/adminMiddleware");

// ==========================================
// STUDENT ROUTES
// ==========================================
router.post(
  "/student",
  authStudent,
  leaveDocumentUploadMiddleware,
  applyStudentLeave
);
router.get("/student", authStudent, getStudentLeaves);
router.patch("/student/:id/cancel", authStudent, cancelStudentLeave);

// ==========================================
// PARENT ROUTES
// ==========================================
router.get("/parent", verifyParent, getParentLeaves);
router.post(
  "/parent",
  verifyParent,
  leaveDocumentUploadMiddleware,
  applyParentLeave
);
router.patch("/parent/:id/cancel", verifyParent, cancelParentLeave);

// ==========================================
// TEACHER ROUTES
// ==========================================
router.get("/teacher", protectTeacher, getTeacherLeaveRequests);
router.patch("/teacher/:id/review", protectTeacher, reviewLeaveRequest);

// ==========================================
// ADMIN ROUTES
// ==========================================
router.get("/admin", adminMiddleware, getAdminLeaves);
router.get("/admin/export", adminMiddleware, exportAdminLeavesCsv);

// ==========================================
// PROTECTED DOCUMENT STREAMING ROUTE
// ==========================================
router.get("/:id/document", streamSupportingDocument);

module.exports = router;