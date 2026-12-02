
const jwt = require("jsonwebtoken");
const Teacher = require("../models/Teacher");

const protectTeacher = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authentication token is required.",
      });
    }

    const token = authHeader.split(" ")[1];

    if (!process.env.JWT_SECRET) {
      return res.status(500).json({
        success: false,
        message: "Server authentication configuration error.",
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (decoded.role !== "teacher" || !decoded.id) {
      return res.status(403).json({
        success: false,
        message: "Teacher access required.",
      });
    }

    const teacher = await Teacher.findById(decoded.id).select("-password");

    if (!teacher) {
      return res.status(401).json({
        success: false,
        message: "Teacher account not found.",
      });
    }

    if (teacher.status !== "Active") {
      return res.status(403).json({
        success: false,
        message: "Teacher account is not active.",
      });
    }

    req.teacher = teacher;

    next();
  } catch (error) {
    console.error("Teacher authentication error:", error);

    return res.status(401).json({
      success: false,
      message: "Invalid or expired teacher token.",
    });
  }
};

module.exports = { protectTeacher };
