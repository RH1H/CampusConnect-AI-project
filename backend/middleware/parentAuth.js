const jwt = require("jsonwebtoken");

const verifyParent = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ success: false, message: "Missing or malformed Authorization header" });
  }
  const token = authHeader.split(" ")[1];
  try {
    if (!process.env.JWT_SECRET) {
      return res.status(500).json({ success: false, message: "JWT secret is not configured" });
    }
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (payload.role !== "parent" || !payload.id) {
      return res.status(403).json({ success: false, message: "Parent access only" });
    }
    req.parentId = payload.id;
    next();
  } catch (error) {
    return res.status(401).json({ success: false, message: "Invalid or expired token" });
  }
};

module.exports = verifyParent;
