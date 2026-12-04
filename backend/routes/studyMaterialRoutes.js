const express = require("express");
const router = express.Router();

const {
  getTeacherAssignedClassesAndSubjects,
  uploadStudyMaterial,
  getTeacherStudyMaterials,
  getTeacherMaterialStats,
  updateStudyMaterial,
  replaceStudyMaterialFile,
  deleteStudyMaterial,
  previewTeacherStudyMaterial,
  downloadTeacherStudyMaterial,
  getStudentStudyMaterials,
  getStudentBookmarks,
  getStudentStudyMaterialById,
  previewStudentStudyMaterial,
  downloadStudentStudyMaterial,
  addStudentBookmark,
  removeStudentBookmark,
} = require("../controllers/studyMaterialController");

const { protectTeacher } = require("../middleware/teacherAuth");
const authStudent = require("../middleware/authStudent");
const {
  studyMaterialUploadMiddleware,
} = require("../middleware/studyMaterialUpload");

// ==========================================
// TEACHER ROUTES
// Keep static paths BEFORE /:id routes
// ==========================================

router.get(
  "/teacher/assigned-classes",
  protectTeacher,
  getTeacherAssignedClassesAndSubjects
);

router.get(
  "/teacher/stats",
  protectTeacher,
  getTeacherMaterialStats
);

router.get(
  "/teacher",
  protectTeacher,
  getTeacherStudyMaterials
);

router.post(
  "/teacher",
  protectTeacher,
  studyMaterialUploadMiddleware,
  uploadStudyMaterial
);

router.get(
  "/teacher/:id/preview",
  protectTeacher,
  previewTeacherStudyMaterial
);

router.get(
  "/teacher/:id/download",
  protectTeacher,
  downloadTeacherStudyMaterial
);

router.put(
  "/teacher/:id/file",
  protectTeacher,
  studyMaterialUploadMiddleware,
  replaceStudyMaterialFile
);

router.put(
  "/teacher/:id",
  protectTeacher,
  updateStudyMaterial
);

router.delete(
  "/teacher/:id",
  protectTeacher,
  deleteStudyMaterial
);

// ==========================================
// STUDENT ROUTES
// Keep static paths BEFORE /:id routes
// ==========================================

router.get(
  "/student/bookmarks",
  authStudent,
  getStudentBookmarks
);

router.get(
  "/student",
  authStudent,
  getStudentStudyMaterials
);

router.get(
  "/student/:id/preview",
  authStudent,
  previewStudentStudyMaterial
);

router.get(
  "/student/:id/download",
  authStudent,
  downloadStudentStudyMaterial
);

router.post(
  "/student/:id/bookmark",
  authStudent,
  addStudentBookmark
);

router.delete(
  "/student/:id/bookmark",
  authStudent,
  removeStudentBookmark
);

router.get(
  "/student/:id",
  authStudent,
  getStudentStudyMaterialById
);

module.exports = router;