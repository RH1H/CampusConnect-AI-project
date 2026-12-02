const Admin = require("../models/Admin");
const Student = require("../models/Student");
const Teacher = require("../models/Teacher");
const Parent = require("../models/Parent");
const Institution = require("../models/Institution");
const Subject = require("../models/Subject");
const Attendance = require("../models/Attendance");
const TeacherAssignment = require("../models/TeacherAssignment");

const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

// Lightweight inline schemas so Notifications & Settings persist in MongoDB
// without requiring separate model files.
const AdminNotification =
  mongoose.models.AdminNotification ||
  mongoose.model(
    "AdminNotification",
    new mongoose.Schema(
      {
        title: { type: String, required: true, trim: true },
        message: { type: String, required: true, trim: true },
        type: {
          type: String,
          enum: ["System", "Approval", "Alert"],
          default: "System",
        },
        date: { type: Date, default: Date.now },
        read: { type: Boolean, default: false },
      },
      { timestamps: true }
    )
  );

const AdminSettings =
  mongoose.models.AdminSettings ||
  mongoose.model(
    "AdminSettings",
    new mongoose.Schema(
      {
        key: { type: String, unique: true, default: "global" },
        institutionName: {
          type: String,
          default: "CampusConnect AI University",
        },
        adminEmail: { type: String, default: "admin@campusconnect.ai" },
        supportPhone: { type: String, default: "+91 00000 00000" },
        allowTeacherSelfReg: { type: Boolean, default: true },
        requireParentVerification: { type: Boolean, default: true },
        maintenanceMode: { type: Boolean, default: false },
        aiModelEngine: {
          type: String,
          default: "GPT-4o Academic Core",
        },
      },
      { timestamps: true }
    )
  );

// =====================================
// ADMIN LOGIN
// =====================================
const adminLogin = async (req, res) => {
  try {
    const { email, password } = req.body || {};

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required.",
      });
    }

    const admin = await Admin.findOne({
      email: email.trim().toLowerCase(),
    }).select("+password");

    if (!admin) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    if (admin.status !== "Active") {
      return res.status(403).json({
        success: false,
        message: "Your admin account is inactive.",
      });
    }

    if (!admin.password) {
      throw new Error("Admin password is missing in database.");
    }

    const isMatch = await bcrypt.compare(password, admin.password);

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET is not configured.");
    }

    const token = jwt.sign(
      {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
      },
      process.env.JWT_SECRET,
      {
        expiresIn: "1d",
      }
    );

    return res.status(200).json({
      success: true,
      message: "Login successful.",
      token,
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
      },
    });
  } catch (error) {
    console.error("Admin login error:", error);

    return res.status(500).json({
      success: false,
      message: "Login failed.",
    });
  }
};

// =====================================
// DASHBOARD STATISTICS
// =====================================
const getDashboardStats = async (req, res) => {
  try {
    const [
      totalStudents,
      totalTeachers,
      totalParents,
      totalInstitutions,
      pendingTeachers,
      pendingParents,
    ] = await Promise.all([
      Student.countDocuments(),
      Teacher.countDocuments(),
      Parent.countDocuments(),
      Institution.countDocuments(),
      Teacher.countDocuments({ status: "Pending" }),
      Parent.countDocuments({ status: "Pending" }),
    ]);

    return res.status(200).json({
      success: true,
      stats: {
        totalStudents,
        totalTeachers,
        totalParents,
        totalInstitutions,
        pendingTeachers,
        pendingParents,
        pendingApprovals: pendingTeachers + pendingParents,
      },
    });
  } catch (error) {
    console.error("Dashboard statistics error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch dashboard statistics.",
    });
  }
};

// =====================================
// GET PENDING TEACHERS
// =====================================
const getPendingTeachers = async (req, res) => {
  try {
    const teachers = await Teacher.find({
      status: "Pending",
    })
      .select("-password")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: teachers.length,
      teachers,
    });
  } catch (error) {
    console.error("Get pending teachers error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch pending teachers.",
    });
  }
};

// =====================================
// GET ALL REGISTERED TEACHERS
// =====================================
const getAllTeachers = async (req, res) => {
  try {
    const teachers = await Teacher.find()
      .select("-password")
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: teachers.length,
      teachers,
    });
  } catch (error) {
    console.error("Get all teachers error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch teachers.",
    });
  }
};

// =====================================
// GET PENDING PARENTS
// =====================================
const getPendingParents = async (req, res) => {
  try {
    const parents = await Parent.find({
      status: "Pending",
    })
      .select("-password")
      .sort({ createdAt: -1 })
      .lean();

    const parentsWithStudents = await Promise.all(
      parents.map(async (parent) => {
        let linkedStudent = null;

        if (parent.student) {
          try {
            linkedStudent = await Student.findById(String(parent.student))
              .select("studentId firstName lastName")
              .lean();
          } catch (studentError) {
            console.error(
              `Unable to resolve student for parent ${parent._id}:`,
              studentError.message
            );
          }
        }

        return {
          ...parent,
          student: linkedStudent,
          studentLinkValid: Boolean(linkedStudent),
        };
      })
    );

    return res.status(200).json({
      success: true,
      count: parentsWithStudents.length,
      parents: parentsWithStudents,
    });
  } catch (error) {
    console.error("Get pending parents error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch pending parents.",
    });
  }
};

// =====================================
// GET ALL REGISTERED PARENTS
// =====================================
const getAllParents = async (req, res) => {
  try {
    const parents = await Parent.find()
      .select("-password")
      .sort({ createdAt: -1 })
      .lean();

    const parentsWithStudents = await Promise.all(
      parents.map(async (parent) => {
        let linkedStudent = null;

        if (parent.student) {
          try {
            linkedStudent = await Student.findById(String(parent.student))
              .select(
                "studentId firstName lastName email department course academicYear semester section collegeName"
              )
              .lean();
          } catch (studentError) {
            console.error(
              `Unable to resolve student for parent ${parent._id}:`,
              studentError.message
            );
          }
        }

        return {
          ...parent,
          student: linkedStudent,
          studentLinkValid: Boolean(linkedStudent),
        };
      })
    );

    return res.status(200).json({
      success: true,
      count: parentsWithStudents.length,
      parents: parentsWithStudents,
    });
  } catch (error) {
    console.error("Get all parents error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch registered parents.",
    });
  }
};

// =====================================
// UPDATE TEACHER STATUS
// =====================================
const updateTeacherStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid teacher ID.",
      });
    }

    if (!["Active", "Inactive"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be Active or Inactive.",
      });
    }

    const teacher = await Teacher.findByIdAndUpdate(
      id,
      { status },
      {
        new: true,
        runValidators: true,
      }
    ).select("-password");

    if (!teacher) {
      return res.status(404).json({
        success: false,
        message: "Teacher not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message:
        status === "Active"
          ? "Teacher approved successfully."
          : "Teacher rejected successfully.",
      teacher,
    });
  } catch (error) {
    console.error("Update teacher status error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update teacher status.",
    });
  }
};

// =====================================
// UPDATE PARENT STATUS
// =====================================
const updateParentStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, relationshipVerified } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid parent ID.",
      });
    }

    if (!["Active", "Inactive"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be Active or Inactive.",
      });
    }

    if (status === "Active" && relationshipVerified !== true) {
      return res.status(400).json({
        success: false,
        message:
          "Verify the parent's relationship with the student before approval.",
      });
    }

    const parent = await Parent.findById(id);

    if (!parent) {
      return res.status(404).json({
        success: false,
        message: "Parent not found.",
      });
    }

    if (status === "Active") {
      if (!parent.student) {
        return res.status(400).json({
          success: false,
          message: "This parent does not have a linked student reference.",
        });
      }

      let student = null;

      try {
        student = await Student.findById(String(parent.student)).select(
          "studentId firstName lastName"
        );
      } catch (studentError) {
        console.error("Parent student lookup error:", studentError);
      }

      if (!student) {
        return res.status(400).json({
          success: false,
          message:
            "The linked student ID does not match any student record. Please correct the parent-student reference in MongoDB Compass.",
        });
      }
    }

    parent.status = status;
    await parent.save();

    return res.status(200).json({
      success: true,
      message:
        status === "Active"
          ? "Parent approved successfully."
          : "Parent rejected successfully.",
      parent: {
        id: parent._id,
        firstName: parent.firstName,
        lastName: parent.lastName,
        email: parent.email,
        status: parent.status,
      },
    });
  } catch (error) {
    console.error("Update parent status error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update parent status.",
    });
  }
};

// =====================================
// GET ALL STUDENTS
// =====================================
const getAllStudents = async (req, res) => {
  try {
    const search = req.query.search?.trim() || "";

    const filter = search
      ? {
          $or: [
            { studentId: { $regex: search, $options: "i" } },
            { firstName: { $regex: search, $options: "i" } },
            { lastName: { $regex: search, $options: "i" } },
            { email: { $regex: search, $options: "i" } },
            { department: { $regex: search, $options: "i" } },
            { collegeName: { $regex: search, $options: "i" } },
          ],
        }
      : {};

    const students = await Student.find(filter)
      .select(
        "studentId firstName lastName email mobileNumber dateOfBirth gender collegeName course department academicYear semester section profilePicture status createdAt"
      )
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: students.length,
      students,
    });
  } catch (error) {
    console.error("Get students error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve student details.",
    });
  }
};

// =====================================
// GET ALL INSTITUTIONS
// =====================================
const getAllInstitutions = async (req, res) => {
  try {
    const search = req.query.search?.trim() || "";

    const filter = search
      ? {
          $or: [
            { institutionCode: { $regex: search, $options: "i" } },
            { institutionName: { $regex: search, $options: "i" } },
            { institutionType: { $regex: search, $options: "i" } },
            { city: { $regex: search, $options: "i" } },
            { state: { $regex: search, $options: "i" } },
          ],
        }
      : {};

    const institutions = await Institution.find(filter)
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: institutions.length,
      institutions,
    });
  } catch (error) {
    console.error("Get institutions error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch institutions.",
    });
  }
};

// =====================================
// CREATE INSTITUTION
// =====================================
const createInstitution = async (req, res) => {
  try {
    const {
      institutionCode,
      institutionName,
      institutionType,
      email,
      phone,
      address,
      city,
      state,
      status,
    } = req.body || {};

    if (
      typeof institutionCode !== "string" ||
      !institutionCode.trim() ||
      typeof institutionName !== "string" ||
      !institutionName.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Institution code and name are required.",
      });
    }

    const normalizedCode = institutionCode.trim().toUpperCase();

    const existing = await Institution.findOne({
      institutionCode: normalizedCode,
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "Institution code already exists.",
      });
    }

    const institution = await Institution.create({
      institutionCode: normalizedCode,
      institutionName: institutionName.trim(),
      institutionType,
      email,
      phone,
      address,
      city,
      state,
      status,
    });

    return res.status(201).json({
      success: true,
      message: "Institution created successfully.",
      institution,
    });
  } catch (error) {
    console.error("Create institution error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Institution code already exists.",
      });
    }

    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to create institution.",
    });
  }
};

// =====================================
// UPDATE INSTITUTION
// =====================================
const updateInstitution = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid institution ID.",
      });
    }

    const allowedFields = [
      "institutionCode",
      "institutionName",
      "institutionType",
      "email",
      "phone",
      "address",
      "city",
      "state",
      "status",
    ];

    const updates = {};

    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    });

    if (updates.institutionCode !== undefined) {
      if (
        typeof updates.institutionCode !== "string" ||
        !updates.institutionCode.trim()
      ) {
        return res.status(400).json({
          success: false,
          message: "Institution code cannot be empty.",
        });
      }

      updates.institutionCode = updates.institutionCode.trim().toUpperCase();
    }

    if (updates.institutionName !== undefined) {
      if (
        typeof updates.institutionName !== "string" ||
        !updates.institutionName.trim()
      ) {
        return res.status(400).json({
          success: false,
          message: "Institution name cannot be empty.",
        });
      }

      updates.institutionName = updates.institutionName.trim();
    }

    if (
      updates.status !== undefined &&
      !["Active", "Inactive"].includes(updates.status)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid institution status.",
      });
    }

    const institution = await Institution.findByIdAndUpdate(id, updates, {
      new: true,
      runValidators: true,
    });

    if (!institution) {
      return res.status(404).json({
        success: false,
        message: "Institution not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Institution updated successfully.",
      institution,
    });
  } catch (error) {
    console.error("Update institution error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Institution code already exists.",
      });
    }

    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to update institution.",
    });
  }
};

// =====================================
// UPDATE INSTITUTION STATUS
// =====================================
const updateInstitutionStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid institution ID.",
      });
    }

    if (!["Active", "Inactive"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be Active or Inactive.",
      });
    }

    const institution = await Institution.findByIdAndUpdate(
      id,
      { status },
      { new: true, runValidators: true }
    );

    if (!institution) {
      return res.status(404).json({
        success: false,
        message: "Institution not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: `Institution ${status.toLowerCase()} successfully.`,
      institution,
    });
  } catch (error) {
    console.error("Update institution status error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update institution status.",
    });
  }
};

// =====================================
// DELETE INSTITUTION
// =====================================
const deleteInstitution = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid institution ID.",
      });
    }

    const institution = await Institution.findByIdAndDelete(id);

    if (!institution) {
      return res.status(404).json({
        success: false,
        message: "Institution not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Institution deleted successfully.",
      institution,
    });
  } catch (error) {
    console.error("Delete institution error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete institution.",
    });
  }
};

// =====================================
// GET ALL SUBJECTS
// =====================================
const getAllSubjects = async (req, res) => {
  try {
    const { search, institutionCode } = req.query;

    const filter = {};

    if (institutionCode && institutionCode.trim()) {
      filter.institutionCode = institutionCode.trim().toUpperCase();
    }

    if (search && search.trim()) {
      const searchRegex = {
        $regex: search.trim(),
        $options: "i",
      };

      filter.$or = [
        { name: searchRegex },
        { code: searchRegex },
        { course: searchRegex },
        { department: searchRegex },
        { institutionCode: searchRegex },
      ];
    }

    const subjects = await Subject.find(filter)
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: subjects.length,
      subjects,
    });
  } catch (error) {
    console.error("Get subjects error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch subjects.",
    });
  }
};

// =====================================
// CREATE SUBJECT
// =====================================
const createSubject = async (req, res) => {
  try {
    const {
      institutionCode,
      name,
      code,
      course,
      department,
      academicYear,
      semester,
      credits,
      description,
    } = req.body || {};

    const requiredFields = {
      institutionCode,
      name,
      code,
      course,
      department,
      academicYear,
      semester,
    };

    const missingField = Object.values(requiredFields).some(
      (value) => typeof value !== "string" || !value.trim()
    );

    if (missingField) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required subject details.",
      });
    }

    const normalizedInstitutionCode = institutionCode.trim().toUpperCase();
    const normalizedSubjectCode = code.trim().toUpperCase();

    const institution = await Institution.findOne({
      institutionCode: normalizedInstitutionCode,
    });

    if (!institution) {
      return res.status(404).json({
        success: false,
        message: "Selected institution was not found.",
      });
    }

    if (
      credits !== undefined &&
      (!Number.isFinite(Number(credits)) || Number(credits) < 0)
    ) {
      return res.status(400).json({
        success: false,
        message: "Credits must be a valid non-negative number.",
      });
    }

    const subject = await Subject.create({
      institutionCode: normalizedInstitutionCode,
      name: name.trim(),
      code: normalizedSubjectCode,
      course: course.trim(),
      department: department.trim(),
      academicYear: academicYear.trim(),
      semester: semester.trim(),
      credits: credits === undefined ? 3 : Number(credits),
      description: typeof description === "string" ? description.trim() : "",
      status: "Active",
    });

    return res.status(201).json({
      success: true,
      message: "Subject created successfully.",
      subject,
    });
  } catch (error) {
    console.error("Create subject error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This subject code already exists for the institution.",
      });
    }

    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to create subject.",
    });
  }
};

// =====================================
// UPDATE SUBJECT
// =====================================
const updateSubject = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid subject ID.",
      });
    }

    const {
      institutionCode,
      name,
      code,
      course,
      department,
      academicYear,
      semester,
      credits,
      description,
    } = req.body || {};

    const requiredFields = {
      institutionCode,
      name,
      code,
      course,
      department,
      academicYear,
      semester,
    };

    const missingField = Object.values(requiredFields).some(
      (value) => typeof value !== "string" || !value.trim()
    );

    if (missingField) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required subject details.",
      });
    }

    const normalizedInstitutionCode = institutionCode.trim().toUpperCase();
    const normalizedSubjectCode = code.trim().toUpperCase();

    const institution = await Institution.findOne({
      institutionCode: normalizedInstitutionCode,
    });

    if (!institution) {
      return res.status(404).json({
        success: false,
        message: "Selected institution was not found.",
      });
    }

    if (
      credits !== undefined &&
      (!Number.isFinite(Number(credits)) || Number(credits) < 0)
    ) {
      return res.status(400).json({
        success: false,
        message: "Credits must be a valid non-negative number.",
      });
    }

    const subject = await Subject.findByIdAndUpdate(
      id,
      {
        institutionCode: normalizedInstitutionCode,
        name: name.trim(),
        code: normalizedSubjectCode,
        course: course.trim(),
        department: department.trim(),
        academicYear: academicYear.trim(),
        semester: semester.trim(),
        ...(credits !== undefined && { credits: Number(credits) }),
        description: typeof description === "string" ? description.trim() : "",
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!subject) {
      return res.status(404).json({
        success: false,
        message: "Subject not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Subject updated successfully.",
      subject,
    });
  } catch (error) {
    console.error("Update subject error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This subject code already exists for the institution.",
      });
    }

    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to update subject.",
    });
  }
};

// =====================================
// UPDATE SUBJECT STATUS
// =====================================
const updateSubjectStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid subject ID.",
      });
    }

    if (!["Active", "Inactive"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be Active or Inactive.",
      });
    }

    const subject = await Subject.findByIdAndUpdate(
      id,
      { status },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!subject) {
      return res.status(404).json({
        success: false,
        message: "Subject not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: `Subject ${status.toLowerCase()} successfully.`,
      subject,
    });
  } catch (error) {
    console.error("Update subject status error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update subject status.",
    });
  }
};

// =====================================
// DELETE SUBJECT
// =====================================
const deleteSubject = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid subject ID.",
      });
    }

    const subject = await Subject.findByIdAndDelete(id);

    if (!subject) {
      return res.status(404).json({
        success: false,
        message: "Subject not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Subject deleted successfully.",
      subject,
    });
  } catch (error) {
    console.error("Delete subject error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete subject.",
    });
  }
};

// =====================================
// AGGREGATED ATTENDANCE SUMMARY FOR ADMIN
// Matches Attendance.js (records[] + TeacherAssignment lookup)
// =====================================
const getAttendanceSummary = async (req, res) => {
  try {
    const attendanceSummary = await Attendance.aggregate([
      { $unwind: "$records" },
      {
        $lookup: {
          from: TeacherAssignment.collection.name,
          localField: "assignment",
          foreignField: "_id",
          as: "assignmentInfo",
        },
      },
      {
        $unwind: {
          path: "$assignmentInfo",
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $group: {
          _id: {
            course: "$course",
            semester: "$assignmentInfo.semester",
            section: "$section",
            subject: "$assignmentInfo.subject",
            date: "$date",
          },
          totalStudents: { $sum: 1 },
          presentCount: {
            $sum: {
              $cond: [{ $eq: ["$records.status", "Present"] }, 1, 0],
            },
          },
          absentCount: {
            $sum: {
              $cond: [{ $eq: ["$records.status", "Absent"] }, 1, 0],
            },
          },
        },
      },
      {
        $project: {
          _id: 0,
          course: "$_id.course",
          semester: { $ifNull: ["$_id.semester", "N/A"] },
          section: "$_id.section",
          subject: { $ifNull: ["$_id.subject", "N/A"] },
          date: "$_id.date",
          totalStudents: 1,
          presentToday: "$presentCount",
          absentToday: "$absentCount",
          percentage: {
            $concat: [
              {
                $toString: {
                  $cond: [
                    { $gt: ["$totalStudents", 0] },
                    {
                      $round: [
                        {
                          $multiply: [
                            { $divide: ["$presentCount", "$totalStudents"] },
                            100,
                          ],
                        },
                        1,
                      ],
                    },
                    0,
                  ],
                },
              },
              "%",
            ],
          },
          status: { $literal: "Logged" },
        },
      },
      { $sort: { date: -1, course: 1, section: 1 } },
    ]);

    return res.status(200).json({
      success: true,
      count: attendanceSummary.length,
      attendance: attendanceSummary,
    });
  } catch (error) {
    console.error("Get attendance summary error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch attendance summary.",
    });
  }
};

// =====================================
// NOTIFICATIONS (PERSISTED IN MONGODB)
// =====================================
const getNotifications = async (req, res) => {
  try {
    const notifications = await AdminNotification.find()
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    return res.status(200).json({
      success: true,
      notifications,
    });
  } catch (error) {
    console.error("Get admin notifications error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch notifications.",
    });
  }
};

const createNotification = async (req, res) => {
  try {
    const { title, message, type } = req.body || {};

    if (!title?.trim() || !message?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Notification title and message are required.",
      });
    }

    const notification = await AdminNotification.create({
      title: title.trim(),
      message: message.trim(),
      type: ["System", "Approval", "Alert"].includes(type) ? type : "System",
      date: new Date(),
      read: false,
    });

    return res.status(201).json({
      success: true,
      message: "Broadcast notification saved.",
      notification,
    });
  } catch (error) {
    console.error("Create admin notification error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create notification.",
    });
  }
};

// =====================================
// SETTINGS (PERSISTED IN MONGODB)
// =====================================
const getSettings = async (req, res) => {
  try {
    let settings = await AdminSettings.findOne({ key: "global" }).lean();

    if (!settings) {
      settings = await AdminSettings.create({ key: "global" });
    }

    return res.status(200).json({
      success: true,
      settings,
    });
  } catch (error) {
    console.error("Get admin settings error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch admin settings.",
    });
  }
};

const updateSettings = async (req, res) => {
  try {
    const {
      institutionName,
      adminEmail,
      supportPhone,
      allowTeacherSelfReg,
      requireParentVerification,
      maintenanceMode,
      aiModelEngine,
    } = req.body || {};

    const settings = await AdminSettings.findOneAndUpdate(
      { key: "global" },
      {
        ...(institutionName !== undefined && {
          institutionName: String(institutionName).trim(),
        }),
        ...(adminEmail !== undefined && {
          adminEmail: String(adminEmail).trim(),
        }),
        ...(supportPhone !== undefined && {
          supportPhone: String(supportPhone).trim(),
        }),
        ...(allowTeacherSelfReg !== undefined && {
          allowTeacherSelfReg: Boolean(allowTeacherSelfReg),
        }),
        ...(requireParentVerification !== undefined && {
          requireParentVerification: Boolean(requireParentVerification),
        }),
        ...(maintenanceMode !== undefined && {
          maintenanceMode: Boolean(maintenanceMode),
        }),
        ...(aiModelEngine !== undefined && {
          aiModelEngine: String(aiModelEngine).trim(),
        }),
      },
      { new: true, upsert: true, runValidators: true }
    );

    return res.status(200).json({
      success: true,
      message: "Settings saved successfully.",
      settings,
    });
  } catch (error) {
    console.error("Update admin settings error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to save settings.",
    });
  }
};

// =====================================
// SUPER ADMIN DASHBOARD STATISTICS
// =====================================
const getSuperAdminStats = async (req, res) => {
  try {
    const [
      totalInstitutions,
      totalStudents,
      totalTeachers,
      totalParents,
      pendingInstitutions,
      activeInstitutions,
      totalAdmins,
    ] = await Promise.all([
      Institution.countDocuments(),
      Student.countDocuments(),
      Teacher.countDocuments(),
      Parent.countDocuments(),
      Institution.countDocuments({ status: "Inactive" }),
      Institution.countDocuments({ status: "Active" }),
      Admin.countDocuments({ role: "admin", status: "Active" }),
    ]);

    return res.status(200).json({
      success: true,
      stats: {
        totalInstitutions,
        totalStudents,
        totalTeachers,
        totalParents,
        totalAdmins,
        pendingInstitutions,
        activeInstitutions,
      },
    });
  } catch (error) {
    console.error("Super admin stats error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch dashboard statistics.",
    });
  }
};

// =====================================
// GET ALL PENDING INSTITUTIONS (Super Admin)
// =====================================
const getPendingInstitutions = async (req, res) => {
  try {
    const institutions = await Institution.find({
      status: "Inactive",
    })
      .select("-password")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: institutions.length,
      institutions,
    });
  } catch (error) {
    console.error("Get pending institutions error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch pending institutions.",
    });
  }
};

// =====================================
// APPROVE INSTITUTION (Super Admin)
// =====================================
const approveInstitution = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid institution ID.",
      });
    }

    const existing = await Institution.findById(id);

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Institution not found.",
      });
    }

    if (existing.status === "Active") {
      return res.status(200).json({
        success: true,
        message: "Institution is already active.",
        institution: existing,
      });
    }

    existing.status = "Active";
    await existing.save();

    return res.status(200).json({
      success: true,
      message: "Institution approved successfully.",
      institution: existing,
    });
  } catch (error) {
    console.error("Approve institution error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to approve institution.",
    });
  }
};

// =====================================
// GET ALL USERS (Super Admin)
// =====================================
const getAllUsers = async (req, res) => {
  try {
    const users = await Promise.all([
      {
        role: "student",
        count: await Student.countDocuments(),
      },
      {
        role: "teacher",
        count: await Teacher.countDocuments(),
      },
      {
        role: "parent",
        count: await Parent.countDocuments(),
      },
      {
        role: "admin",
        count: await Admin.countDocuments({ role: "admin" }),
      },
      {
        role: "superadmin",
        count: await Admin.countDocuments({ role: "superadmin" }),
      },
      {
        role: "institution",
        count: await Institution.countDocuments(),
      },
    ]);

    return res.status(200).json({
      success: true,
      users,
    });
  } catch (error) {
    console.error("Get all users error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch user statistics.",
    });
  }
};

// =====================================
// CREATE NEW SUPER ADMIN
// =====================================
const createSuperAdmin = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: "Name, email and password are required.",
      });
    }

    const existingAdmin = await Admin.findOne({
      email: email.trim().toLowerCase(),
    });

    if (existingAdmin) {
      return res.status(409).json({
        success: false,
        message: "A user with this email already exists.",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const superAdmin = await Admin.create({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password: hashedPassword,
      role: "superadmin",
      status: "Active",
    });

    return res.status(201).json({
      success: true,
      message: "Super admin created successfully.",
      superAdmin: {
        id: superAdmin._id,
        name: superAdmin.name,
        email: superAdmin.email,
        role: superAdmin.role,
      },
    });
  } catch (error) {
    console.error("Create super admin error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create super admin.",
    });
  }
};

// =====================================
// EXPORT CONTROLLERS
// =====================================
module.exports = {
  adminLogin,
  getDashboardStats,

  getPendingTeachers,
  getAllTeachers,
  getPendingParents,
  getAllParents,

  updateTeacherStatus,
  updateParentStatus,

  getAllStudents,

  // Institution controllers
  getAllInstitutions,
  createInstitution,
  updateInstitution,
  updateInstitutionStatus,
  deleteInstitution,

  // Subject controllers
  getAllSubjects,
  createSubject,
  updateSubject,
  updateSubjectStatus,
  deleteSubject,

  // Attendance, Notifications & Settings
  getAttendanceSummary,
  getNotifications,
  createNotification,
  getSettings,
  updateSettings,

  // Super Admin controllers
  getSuperAdminStats,
  getPendingInstitutions,
  approveInstitution,
  getAllUsers,
  createSuperAdmin,
};