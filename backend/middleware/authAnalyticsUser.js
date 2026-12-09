
const jwt = require("jsonwebtoken");
const Student = require("../models/Student");
const Teacher = require("../models/Teacher");
const Parent = require("../models/Parent");
const Admin = require("../models/Admin");

const authAnalyticsUser = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authentication token is required.",
      });
    }

    if (!process.env.JWT_SECRET) {
      return res.status(500).json({
        success: false,
        message: "Server authentication configuration error.",
      });
    }

    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const role = String(decoded?.role || "").trim().toLowerCase();
    const userId = decoded?.id || decoded?._id || decoded?.sub;

    if (!userId || !["student", "teacher", "parent", "admin", "superadmin"].includes(role)) {
      return res.status(403).json({
        success: false,
        message: "Access denied. Authorized portal account required.",
      });
    }

    let user = null;
    if (role === "student") {
      user = await Student.findById(userId).select("-password").lean();
    } else if (role === "teacher") {
      user = await Teacher.findById(userId).select("-password").lean();
    } else if (role === "parent") {
      user = await Parent.findById(userId).select("-password").lean();
    } else {
      user = await Admin.findById(userId).select("-password").lean();
    }

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User account not found.",
      });
    }

    if (user.status !== "Active") {
      return res.status(403).json({
        success: false,
        message: "Your account is not active.",
      });
    }

    const displayName =
      user.name ||
      `${user.firstName || ""} ${user.lastName || ""}`.trim() ||
      "User";

    req.analyticsUser = {
      id: String(user._id),
      objectId: user._id,
      role: role === "superadmin" ? "admin" : role,
      rawRole: role,
      name: displayName,
      institutionCode: String(user.institutionCode || "")
        .trim()
        .toUpperCase(),
      studentObjectId:
        role === "student"
          ? user._id
          : role === "parent"
            ? user.student || null
            : null,
      profile: user,
    };

    if (role === "teacher") req.teacher = user;
    if (role === "parent") req.parentId = String(user._id);
    if (role === "student") req.user = decoded;
    if (role === "admin" || role === "superadmin") {
      req.admin = decoded;
      req.user = decoded;
    }

    return next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token. Please login again.",
    });
  }
};

module.exports = authAnalyticsUser;
