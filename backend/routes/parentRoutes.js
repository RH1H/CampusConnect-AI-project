
const express = require("express");
const router = express.Router();

const {
  registerParent,
  loginParent,
} = require("../controllers/parentController");

// Parent registration
router.post("/register", registerParent);

// Parent login
router.post("/login", loginParent);

module.exports = router;
