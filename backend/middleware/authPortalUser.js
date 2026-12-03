const jwt = require("jsonwebtoken");
const Student = require("../models/Student");
const Teacher = require("../models/Teacher");
const Parent = require("../models/Parent");

const MODEL_BY_ROLE = {
  student: { model: Student, modelName: "Student" },
  teacher: { model: Teacher, modelName: "Teacher" },
  parent: { model: Parent, modelName: "Parent" },
};

const authPortalUser = async (req, res, next) => {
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

    if (!MODEL_BY_ROLE[role] || !userId) {
      return res.status(403).json({
        success: false,
        message: "Chatbot is available only for Student, Teacher, and Parent portals.",
      });
    }

    const { model, modelName } = MODEL_BY_ROLE[role];
    const user = await model.findById(userId).select("-password").lean();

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

    const fullName = `${user.firstName || ""} ${user.lastName || ""}`.trim() || "User";

    req.authUser = {
      id: String(user._id),
      objectId: user._id,
      role,
      userModel: modelName,
      name: fullName,
      email: user.email || "",
      institutionCode: String(user.institutionCode || "").trim().toUpperCase(),
      studentObjectId:
        role === "student"
          ? user._id
          : role === "parent"
          ? user.student || null
          : null,
      profile: user,
    };

    return next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired session. Please login again.",
    });
  }
};

module.exports = authPortalUser;