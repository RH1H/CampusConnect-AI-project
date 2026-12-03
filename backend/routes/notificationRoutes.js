const express = require("express");
const router = express.Router();

const {
  getUserNotifications,
  markAsRead,
  markAllAsRead,
  getUnreadCount,
  getSmsDeliveryLogs,
  syncSmsStatuses,
  retryFailedSmsNotifications,
  handleTextbeeStatusWebhook,
  handlePlivoStatusWebhook,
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

// Teacher SMS delivery audit, verification & safe retry routes
router.get("/teacher/sms-logs", protectTeacher, getSmsDeliveryLogs);
router.post("/teacher/sms-sync", protectTeacher, syncSmsStatuses);
router.post("/teacher/sms-retry", protectTeacher, retryFailedSmsNotifications);

// Parent routes
router.get("/parent", verifyParent, getUserNotifications);
router.put("/parent/:id/read", verifyParent, markAsRead);
router.put("/parent/read-all", verifyParent, markAllAsRead);
router.get("/parent/unread-count", verifyParent, getUnreadCount);

// SMS delivery status webhooks
router.post("/webhooks/textbee", handleTextbeeStatusWebhook);
router.post("/webhooks/plivo", handlePlivoStatusWebhook);
router.get("/webhooks/plivo", handlePlivoStatusWebhook);

module.exports = router;