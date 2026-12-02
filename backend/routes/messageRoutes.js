const express = require("express");
const router = express.Router();

const {
  sendMessage,
  getStudentMessages,
  getParentMessages,
  getTeacherMessages,
  markMessageAsRead,
  translateMessage,
} = require("../controllers/messageController");

const authStudent = require("../middleware/authStudent");
const { protectTeacher } = require("../middleware/teacherAuth");
const verifyParent = require("../middleware/parentAuth");

// Middleware to allow any authenticated user
const authenticateAny = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      success: false,
      message: "Authentication token required",
    });
  }
  next();
};

// Send message (teacher to student)
router.post("/to-student", protectTeacher, sendMessage);

// Send message (teacher to parent)
router.post("/to-parent", protectTeacher, sendMessage);

// Send message (parent to teacher)
router.post("/to-teacher", verifyParent, sendMessage);

// Student messages
router.get("/student", authStudent, getStudentMessages);
router.get("/student/:studentId", authStudent, getStudentMessages);

// Parent messages
router.get("/parent", verifyParent, getParentMessages);

// Teacher messages
router.get("/teacher", protectTeacher, getTeacherMessages);

// Mark as read
router.put("/:id/read", authenticateAny, markMessageAsRead);

// Translate message
router.post("/:id/translate", authenticateAny, translateMessage);

module.exports = router;