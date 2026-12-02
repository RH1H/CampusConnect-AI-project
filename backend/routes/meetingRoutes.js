const express = require("express");
const router = express.Router();

const {
  requestMeeting,
  getStudentMeetings,
  getTeacherMeetings,
  updateMeeting,
  cancelMeeting,
  generateMeetingSummary,
} = require("../controllers/meetingController");

const authStudent = require("../middleware/authStudent");
const { protectTeacher } = require("../middleware/teacherAuth");
const verifyParent = require("../middleware/parentAuth");

// Parent request meeting
router.post("/request/:studentId", verifyParent, requestMeeting);

// Student view meetings
router.get("/student/:studentId", authStudent, getStudentMeetings);

// Teacher view meetings
router.get("/teacher/:teacherId", protectTeacher, getTeacherMeetings);

// Update meeting
router.put("/:id", protectTeacher, updateMeeting);

// Cancel meeting
router.delete("/:id/cancel", protectTeacher, cancelMeeting);

// Generate summary
router.post("/:id/summary", protectTeacher, generateMeetingSummary);

module.exports = router;