
const express = require("express");
const router = express.Router();

const adminController = require("../controllers/adminController");
const supportQueryController = require("../controllers/supportQueryController");
const adminMiddleware = require("../middleware/adminMiddleware");

// ==========================================
// PUBLIC ADMIN AUTHENTICATION
// ==========================================
router.post("/login", adminController.adminLogin);

// ==========================================
// PROTECTED ADMIN ROUTES
// ==========================================
router.use(adminMiddleware);

// ==========================================
// DASHBOARD OVERVIEW
// ==========================================
router.get(
  "/dashboard-stats",
  adminController.getDashboardStats
);

// ==========================================
// INSTITUTION MANAGEMENT
// ==========================================
router.get(
  "/institutions",
  adminController.getAllInstitutions
);

router.post(
  "/institutions",
  adminController.createInstitution
);

router.put(
  "/institutions/:id",
  adminController.updateInstitution
);

router.patch(
  "/institutions/:id/status",
  adminController.updateInstitutionStatus
);

router.delete(
  "/institutions/:id",
  adminController.deleteInstitution
);

// ==========================================
// TEACHER MANAGEMENT
// ==========================================
router.get(
  "/teachers",
  adminController.getAllTeachers
);

router.get(
  "/teachers/pending",
  adminController.getPendingTeachers
);

router.patch(
  "/teachers/:id/status",
  adminController.updateTeacherStatus
);

// ==========================================
// PARENT MANAGEMENT
// ==========================================
router.get(
  "/parents",
  adminController.getAllParents
);

router.get(
  "/parents/pending",
  adminController.getPendingParents
);

router.patch(
  "/parents/:id/status",
  adminController.updateParentStatus
);

// ==========================================
// STUDENT MANAGEMENT
// ==========================================
router.get(
  "/students",
  adminController.getAllStudents
);

// ==========================================
// SUBJECT MANAGEMENT
// ==========================================
router.get(
  "/subjects",
  adminController.getAllSubjects
);

router.post(
  "/subjects",
  adminController.createSubject
);

router.put(
  "/subjects/:id",
  adminController.updateSubject
);

router.patch(
  "/subjects/:id/status",
  adminController.updateSubjectStatus
);

router.delete(
  "/subjects/:id",
  adminController.deleteSubject
);

// ==========================================
// ATTENDANCE MANAGEMENT
// ==========================================
router.get(
  "/attendance-summary",
  adminController.getAttendanceSummary
);

// ==========================================
// NOTIFICATION MANAGEMENT
// ==========================================
router.get(
  "/notifications",
  adminController.getNotifications
);

router.post(
  "/notifications",
  adminController.createNotification
);

// ==========================================
// SUPPORT QUERY MANAGEMENT
// ==========================================
router.get(
  "/support-queries",
  supportQueryController.getAdminSupportQueries
);

router.get(
  "/support-queries/teachers",
  supportQueryController.getAdminAssignableTeachers
);

router.patch(
  "/support-queries/:id",
  supportQueryController.updateAdminSupportQuery
);

// ==========================================
// SETTINGS MANAGEMENT
// ==========================================
router.get(
  "/settings",
  adminController.getSettings
);

router.put(
  "/settings",
  adminController.updateSettings
);

// ==========================================
// EXPORT ROUTER
// ==========================================
module.exports = router;