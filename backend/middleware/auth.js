
const jwt = require("jsonwebtoken");

const verifyToken = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      success: false,
      message: "Missing or malformed Authorization header",
    });
  }

  const token = authHeader.split(" ")[1];

  try {
    if (!process.env.JWT_SECRET) {
      return res.status(500).json({
        success: false,
        message: "JWT secret is not configured",
      });
    }

    const payload = jwt.verify(token, process.env.JWT_SECRET);

    if (payload.role !== "teacher" || !payload.id) {
      return res.status(403).json({
        success: false,
        message: "Teacher access only",
      });
    }

    req.teacherId = payload.teacherId;
    req.teacher = {
      _id: payload.id,
      id: payload.id,
      teacherId: payload.teacherId,
      role: payload.role,
    };

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token",
    });
  }
};

module.exports = verifyToken;

