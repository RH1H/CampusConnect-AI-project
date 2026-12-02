
const Parent = require("../models/Parent");
const Student = require("../models/Student");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

// ===================================
// PARENT REGISTRATION
// ===================================
const registerParent = async (req, res) => {
  try {
    const {
      firstName,
      lastName,
      email,
      mobile,
      relationship,
      institutionCode,
      studentId,
      password,
      confirmPassword,
      agree,
    } = req.body;

    // Check required fields
    if (
      !firstName ||
      !lastName ||
      !email ||
      !mobile ||
      !relationship ||
      !institutionCode ||
      !studentId ||
      !password ||
      !confirmPassword
    ) 
    {
      return res.status(400).json({
        success: false,
        message: "Please fill in all required fields.",
      });
    }

    // Validate mobile
    if (!/^[0-9]{10}$/.test(mobile)) 
    {
      return res.status(400).json({
        success: false,
        message: "Enter a valid 10-digit mobile number.",
      });
    }

    // Validate password
    if (password.length < 8) 
    {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 8 characters.",
      });
    }

    if (password !== confirmPassword) 
    {
      return res.status(400).json({
        success: false,
        message: "Passwords do not match.",
      });
    }

    if (agree !== true && agree !== "true") 
    {
      return res.status(400).json({
        success: false,
        message: "Please accept the Terms and Conditions.",
      });
    }

    // Find the existing student
    const student = await Student.findOne({
      studentId: studentId.trim(),
    });

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student ID not found. Please check the ID.",
      });
    }

    // Check duplicate parent email
    const emailfound = email.trim().toLowerCase();

    const existingParent = await Parent.findOne({
      email: emailfound,
    });

    if (existingParent) {
      return res.status(409).json({
        success: false,
        message: "This email is already registered as a parent account.",
      });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 12);

    // Create parent account
    const parent = await Parent.create({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: emailfound,
      mobile,
      relationship,
      institutionCode: institutionCode.trim(),
      student: student._id,
      password: hashedPassword,
      termsAccepted: true,
      termsAcceptedAt: new Date(),
      status: "Pending",
    });

    return res.status(201).json({
      success: true,
      message:
        "Parent registration request submitted. Your relationship with the student is awaiting institution verification.",
      parent: {
        id: parent._id,
        firstName: parent.firstName,
        lastName: parent.lastName,
        email: parent.email,
        relationship: parent.relationship,
        status: parent.status,
      },
    });
  } catch (error) {
    console.error("Parent registration error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This parent email is already registered.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Parent registration failed.",
    });
  }
};

// ===================================
// PARENT LOGIN
// ===================================
const loginParent = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Please enter your email and password.",
      });
    }

    const parent = await Parent.findOne({
  email: email.trim().toLowerCase(),
})
  .select("+password")
  .populate("student", "studentId firstName lastName collegeName");

    if (!parent) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    const passwordMatch = await bcrypt.compare(
      password,
      parent.password
    );

    if (!passwordMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    if (parent.status !== "Active") {
      return res.status(403).json({
        success: false,
        message:
          "Your parent account is awaiting institution approval.",
      });
    }

    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET is missing from environment variables.");
    }

    const token = jwt.sign(
      {
        id: parent._id,
        role: "parent",
      },
      process.env.JWT_SECRET,
      {
        expiresIn: "1d",
      }
    );

    return res.status(200).json({
      success: true,
      message: "Parent login successful.",
      token,
      parent: {
        id: parent._id,
        firstName: parent.firstName,
        lastName: parent.lastName,
        email: parent.email,
        relationship: parent.relationship,
        status: parent.status,
        student: parent.student,
      },
    });
  } catch (error) {
    console.error("Parent login error:", error);

    return res.status(500).json({
      success: false,
      message: "Parent login failed.",
    });
  }
};

module.exports = {
  registerParent,
  loginParent,
};
