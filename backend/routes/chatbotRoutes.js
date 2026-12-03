const express = require("express");
const rateLimit = require("express-rate-limit");

const authPortalUser = require("../middleware/authPortalUser");
const {
  getWelcome,
  getHistory,
  clearHistory,
  sendMessage,
} = require("../controllers/chatbotController");

const router = express.Router();

// All chatbot routes require an active Student, Teacher, or Parent JWT
router.use(authPortalUser);

// Rate-limit chat messages per authenticated user (25 messages per 15 mins)
const chatbotLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => String(req.authUser.id),
  message: {
    success: false,
    message:
      "You have sent too many messages in a short time. Please wait a few minutes or raise a support query.",
  },
});

router.get("/welcome", getWelcome);
router.get("/history", getHistory);
router.delete("/history", clearHistory);
router.post("/message", chatbotLimiter, sendMessage);

module.exports = router;