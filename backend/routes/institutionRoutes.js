
const express = require("express");
const router = express.Router();

const {
  createInstitution,
  getActiveInstitutions,
} = require("../controllers/institutionController");

// Create institution
router.post("/", createInstitution);

// Get active institutions
router.get("/", getActiveInstitutions);

module.exports = router;
