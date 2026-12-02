const express = require("express");
const router = express.Router();

const {
  getUserNotifications,
  markAsRead,
  markAllAsRead,
  getUnreadCount,
} = require("../controllers/notificationController");

const authStudent = require("../middleware/authStudent");
const { protectTeacher } = require("../middleware/teacherAuth");
const verifyParent = require("../middleware/parentAuth");

// Student routes
router.get("/student", authStudent, getUserNotifications);
router.put("/student/:id/read", authStudent, markAsRead);
router.put("/student/read-all", authStudent, markAllAsRead);
router.get("/student/unread-count", authStudent, getUnreadCount);

// Teacher routes
router.get("/teacher", protectTeacher, getUserNotifications);
router.put("/teacher/:id/read", protectTeacher, markAsRead);
router.put("/teacher/read-all", protectTeacher, markAllAsRead);
router.get("/teacher/unread-count", protectTeacher, getUnreadCount);

// Parent routes
router.get("/parent", verifyParent, getUserNotifications);
router.put("/parent/:id/read", verifyParent, markAsRead);
router.put("/parent/read-all", verifyParent, markAllAsRead);
router.get("/parent/unread-count", verifyParent, getUnreadCount);

module.exports = router;