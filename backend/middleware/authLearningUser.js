
const authAnalyticsUser = require("./authAnalyticsUser");

/**
 * Reuses authAnalyticsUser for JWT verification & active DB profile loading,
 * then enforces allowed portal roles for AI Learning Assistant endpoints.
 */
const requireLearningRoles = (...allowedRoles) => [
  authAnalyticsUser,
  (req, res, next) => {
    const user = req.analyticsUser;
    if (!user || !allowedRoles.includes(user.role)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to access this AI Learning resource.",
      });
    }
    req.learningUser = user;
    return next();
  },
];

module.exports = {
  requireLearningRoles,
};