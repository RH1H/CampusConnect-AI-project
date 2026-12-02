
const express = require("express");
const router = express.Router();

const {
  getParentAttendance,
} = require("../controllers/parentAttendanceController");

const verifyParent = require("../middleware/parentAuth");

// Only authenticated parents can view their linked child's attendance.
router.get("/", verifyParent, getParentAttendance);

module.exports = router;
