const express = require("express");
const router = express.Router();

const {
  requestMeeting,
  getStudentMeetings,
  getParentMeetings,
  getTeacherMeetings,
  updateMeeting,
  cancelMeeting,
  generateMeetingSummary,
} = require("../controllers/meetingController");

const authStudent = require("../middleware/authStudent");
const { protectTeacher } = require("../middleware/teacherAuth");
const verifyParent = require("../middleware/parentAuth");

// Parent request & view meetings
router.post("/request/:studentId", verifyParent, requestMeeting);
router.get("/parent", verifyParent, getParentMeetings);

// Student view meetings
router.get("/student/:studentId", authStudent, getStudentMeetings);

// Teacher view meetings
router.get("/teacher", protectTeacher, getTeacherMeetings);
router.get("/teacher/:teacherId", protectTeacher, getTeacherMeetings);

// Update / cancel / summarize meeting
router.put("/:id", protectTeacher, updateMeeting);
router.delete("/:id/cancel", protectTeacher, cancelMeeting);
router.post("/:id/summary", protectTeacher, generateMeetingSummary);

module.exports = router;