const express = require("express");
const router = express.Router();

const {
  createIntervention,
  getInterventions,
  updateIntervention,
} = require("../controllers/interventionController");

const { protectTeacher } = require("../middleware/teacherAuth");
const authAnalyticsUser = require("../middleware/authAnalyticsUser");

router.post("/", protectTeacher, createIntervention);
router.get("/", authAnalyticsUser, getInterventions);
router.patch("/:id", authAnalyticsUser, updateIntervention);

module.exports = router;