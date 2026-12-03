const express = require("express");
const rateLimit = require("express-rate-limit");

const authPortalUser = require("../middleware/authPortalUser");
const {
  createSupportQuery,
  getMySupportQueries,
  getMySupportQueryById,
  closeMySupportQuery,
} = require("../controllers/supportQueryController");

const router = express.Router();

// Student, Teacher, and Parent support query routes
router.use(authPortalUser);

const queryCreateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => String(req.authUser.id),
  message: {
    success: false,
    message: "Too many support queries submitted. Please try again later.",
  },
});

router.post("/", queryCreateLimiter, createSupportQuery);
router.get("/my", getMySupportQueries);
router.get("/my/:id", getMySupportQueryById);
router.patch("/my/:id/close", closeMySupportQuery);

module.exports = router;