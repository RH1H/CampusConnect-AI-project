
const Student = require("../models/Student");
const Institution = require("../models/Institution");
const Subject = require("../models/Subject");
const mongoose = require("mongoose");

const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const registerStudent = async (req, res) => {
  try {
    const {
      studentId,
      firstName,
      lastName,
      dateOfBirth,
      gender,
      email,
      mobileNumber,
      institutionCode,
      course,
      department,
      academicYear,
      semester,
      section,
      parentLinkingCode,
      password,
      confirmPassword,
      termsAccepted
    } = req.body;

    // 1. Validate required fields
    if (
      !studentId || !firstName || !lastName ||
      !dateOfBirth || !gender || !email ||
      !mobileNumber || !institutionCode || !course ||
      !department || !academicYear || !semester ||
      !section || !parentLinkingCode || !password ||
      !confirmPassword
    ) {
      return res.status(400).json({
        success: false,
        message: "Please fill in all required fields"
      });
    }

    // 2. Validate terms
    if (termsAccepted !== "true" && termsAccepted !== true) {
      return res.status(400).json({
        success: false,
        message: "Please accept Terms and Conditions"
      });
    }

    // 3. Validate password
    const passwordPattern =
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

    if (!passwordPattern.test(password)) {
      return res.status(400).json({
        success: false,
        message:
          "Password must contain at least 8 characters, uppercase, lowercase and a number"
      });
    }

    // 4. Confirm password
    if (password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "Passwords do not match"
      });
    }

    // 5. Validate date of birth
    const dob = new Date(dateOfBirth);

    if (
      Number.isNaN(dob.getTime()) ||
      dob >= new Date()
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid date of birth"
      });
    }

    // 6. Validate mobile number
    if (!/^\d{10}$/.test(mobileNumber.trim())) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid 10-digit mobile number"
      });
    }

    // 7. Find active institution
    const institution = await Institution.findOne({
      institutionCode: institutionCode.trim().toUpperCase(),
      status: "Active"
    });

    if (!institution) {
      return res.status(404).json({
        success: false,
        message: "Selected institution not found or inactive"
      });
    }

    // 8. Check duplicate email or student ID
    const existingStudent = await Student.findOne({
      $or: [
        { email: email.trim().toLowerCase() },
        { studentId: studentId.trim() }
      ]
    });

    if (existingStudent) {
      return res.status(409).json({
        success: false,
        message: "Email or Student ID already exists"
      });
    }

    // 9. Hash password
    const hashedPassword = await bcrypt.hash(password, 12);

    // 10. Profile picture
    const profilePicture = req.file
      ? `/uploads/${req.file.filename}`
      : null;

    // 11. Save student in MongoDB
    const student = await Student.create({
      studentId: studentId.trim(),
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      dateOfBirth: dob,
      gender,
      email: email.trim().toLowerCase(),
      mobileNumber: mobileNumber.trim(),
      institutionCode: institution.institutionCode,
      collegeName: institution.institutionName,
      course: course.trim(),
      department: department.trim(),
      academicYear: academicYear.trim(),
      semester: semester.trim(),
      section: section.trim(),
      parentLinkingCode: parentLinkingCode.trim(),
      password: hashedPassword,
      profilePicture,
      termsAccepted: true,
      termsAcceptedAt: new Date()
    });

    return res.status(201).json({
      success: true,
      message: "Student registered successfully!",
      student: {
        id: student._id,
        studentId: student.studentId,
        firstName: student.firstName,
        lastName: student.lastName,
        email: student.email,
        institutionCode: student.institutionCode,
        collegeName: student.collegeName,
        course: student.course,
        department: student.department,
        academicYear: student.academicYear,
        semester: student.semester,
        section: student.section,
        profilePicture: student.profilePicture,
        status: student.status
      }
    });

  } catch (error) {
    console.error("Student Registration Error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Student ID or email already exists"
      });
    }

    return res.status(500).json({
      success: false,
      message: "Student registration failed",
      error: error.message
    });
  }
};


// ======================================
// STUDENT LOGIN
// ======================================
const loginStudent = async (req, res) => {
  try {
    const { studentId, password } = req.body;

    console.log("========== STUDENT LOGIN ==========");
    console.log("Student ID received:", studentId);

    if (!studentId || !password) {
      return res.status(400).json({
        success: false,
        message: "Please enter Student ID and password"
      });
    }

    const student = await Student.findOne({
      studentId: studentId.trim()
    }).select("+password");

    console.log("Student Found:", !!student);

    if (!student) {
      return res.status(401).json({
        success: false,
        message: "Student ID not found"
      });
    }

    if (!student.password) {
      return res.status(500).json({
        success: false,
        message: "Password is missing from the student record"
      });
    }

    const isPasswordCorrect = await bcrypt.compare(
      password,
      student.password
    );

    console.log("Password Match:", isPasswordCorrect);

    if (!isPasswordCorrect) {
      return res.status(401).json({
        success: false,
        message: "Incorrect password"
      });
    }

    if (student.status !== "Active") {
      return res.status(403).json({
        success: false,
        message: "Your account is inactive"
      });
    }

    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET is missing in .env");
    }

    const token = jwt.sign(
      {
        id: student._id,
        studentId: student.studentId,
        role: "student"
      },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );

    console.log("Student login successful!");

    return res.status(200).json({
      success: true,
      message: "Login successful!",
      token,
      student: {
        id: student._id,
        studentId: student.studentId,
        firstName: student.firstName,
        lastName: student.lastName,
        email: student.email,
        mobileNumber: student.mobileNumber,
        institutionCode: student.institutionCode,
        collegeName: student.collegeName,
        course: student.course,
        department: student.department,
        academicYear: student.academicYear,
        semester: student.semester,
        section: student.section,
        profilePicture: student.profilePicture,
        status: student.status
      }
    });

  } catch (error) {
    console.error("STUDENT LOGIN ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Student login failed",
      error: error.message
    });
  }
};


// ======================================
// GET LOGGED-IN STUDENT PROFILE
// ======================================
const getStudentProfile = async (req, res) => {
  try {
    const student = await Student.findById(req.user.id);

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student profile not found"
      });
    }

    return res.status(200).json({
      success: true,
      message: "Student profile fetched successfully",
      student: {
        id: student._id,
        studentId: student.studentId,
        firstName: student.firstName,
        lastName: student.lastName,
        email: student.email,
        mobileNumber: student.mobileNumber,
        institutionCode: student.institutionCode,
        collegeName: student.collegeName,
        course: student.course,
        department: student.department,
        academicYear: student.academicYear,
        semester: student.semester,
        section: student.section,
        profilePicture: student.profilePicture,
        status: student.status
      }
    });

  } catch (error) {
    console.error("Get Student Profile Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch student profile"
    });
  }
};

// ======================================
// GET SUBJECTS FOR LOGGED-IN STUDENT
// ======================================
const resolveSubjectType = (subject) => {
  if (
    subject.subjectType === "Core" ||
    subject.subjectType === "Lab" ||
    subject.subjectType === "Elective"
  ) {
    return subject.subjectType;
  }

  if (/\blab\b|laboratory|practical/i.test(subject.name || "")) {
    return "Lab";
  }

  return "Core";
};

// ======================================
// GET SUBJECTS FOR LOGGED-IN STUDENT
// ======================================
const getStudentSubjects = async (req, res) => {
  try {
    const student = await Student.findById(req.user.id);

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student profile not found",
      });
    }

    const rawSubjects = await Subject.find({
      institutionCode: student.institutionCode,
      course: student.course,
      department: student.department,
      academicYear: student.academicYear,
      semester: student.semester,
      status: "Active",
    })
      .sort({ name: 1 })
      .lean();

    const subjects = rawSubjects.map((subject) => ({
      ...subject,
      subjectType: resolveSubjectType(subject),
    }));

    const mandatoryIds = subjects
      .filter((s) => s.subjectType === "Core" || s.subjectType === "Lab")
      .map((s) => s._id.toString());

    const electiveIdSet = new Set(
      subjects
        .filter((s) => s.subjectType === "Elective")
        .map((s) => s._id.toString())
    );

    const savedElectiveIds = (student.selectedSubjects || [])
      .map((id) => id.toString())
      .filter((id) => electiveIdSet.has(id));

    // Mandatory Core + Labs are always included; keep at most 1 saved elective
    const selectedSubjectIds = [
      ...new Set([
        ...mandatoryIds,
        ...(savedElectiveIds.length > 0 ? [savedElectiveIds[0]] : []),
      ]),
    ];

    return res.status(200).json({
      success: true,
      message: "Student subjects fetched successfully",
      subjects,
      selectedSubjectIds,
      rules: {
        coreCount: subjects.filter((s) => s.subjectType === "Core").length,
        labCount: subjects.filter((s) => s.subjectType === "Lab").length,
        electiveCount: subjects.filter((s) => s.subjectType === "Elective")
          .length,
        requiredElectives: electiveIdSet.size > 0 ? 1 : 0,
      },
    });
  } catch (error) {
    console.error("Get Student Subjects Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch student subjects",
    });
  }
};

// ======================================
// SAVE SELECTED SUBJECTS FOR STUDENT
// Enforces: All Core & Labs locked + exactly 1 Elective (if electives exist)
// ======================================
const saveStudentSubjects = async (req, res) => {
  try {
    const { selectedSubjects } = req.body;

    if (!Array.isArray(selectedSubjects)) {
      return res.status(400).json({
        success: false,
        message: "Selected subjects must be an array",
      });
    }

    const uniqueSubmittedIds = [...new Set(selectedSubjects)];

    const invalidIds = uniqueSubmittedIds.some(
      (id) =>
        typeof id !== "string" || !mongoose.Types.ObjectId.isValid(id)
    );

    if (invalidIds) {
      return res.status(400).json({
        success: false,
        message: "One or more subject IDs are invalid",
      });
    }

    const student = await Student.findById(req.user.id);

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student profile not found",
      });
    }

    const offeredSubjects = await Subject.find({
      institutionCode: student.institutionCode,
      course: student.course,
      department: student.department,
      academicYear: student.academicYear,
      semester: student.semester,
      status: "Active",
    }).lean();

    const offeredMap = new Map(
      offeredSubjects.map((s) => [
        s._id.toString(),
        { ...s, subjectType: resolveSubjectType(s) },
      ])
    );

    const invalidGroupId = uniqueSubmittedIds.some((id) => !offeredMap.has(id));
    if (invalidGroupId) {
      return res.status(400).json({
        success: false,
        message:
          "Some selected subjects are invalid or do not belong to your academic group",
      });
    }

    const mandatoryIds = offeredSubjects
      .filter((s) => {
        const type = resolveSubjectType(s);
        return type === "Core" || type === "Lab";
      })
      .map((s) => s._id.toString());

    const offeredElectiveIds = new Set(
      offeredSubjects
        .filter((s) => resolveSubjectType(s) === "Elective")
        .map((s) => s._id.toString())
    );

    const submittedElectiveIds = uniqueSubmittedIds.filter((id) =>
      offeredElectiveIds.has(id)
    );

    if (offeredElectiveIds.size > 0 && submittedElectiveIds.length !== 1) {
      return res.status(400).json({
        success: false,
        message: "Please select exactly 1 elective subject.",
      });
    }

    const finalSubjectIds = [
      ...new Set([...mandatoryIds, ...submittedElectiveIds]),
    ];

    student.selectedSubjects = finalSubjectIds;
    await student.save();

    const savedSubjects = offeredSubjects.filter((s) =>
      finalSubjectIds.includes(s._id.toString())
    );

    return res.status(200).json({
      success: true,
      message: "Subjects saved successfully",
      selectedSubjectIds: finalSubjectIds,
      selectedSubjects: savedSubjects,
    });
  } catch (error) {
    console.error("Save Student Subjects Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to save selected subjects",
    });
  }
};

module.exports = {
  registerStudent,
  loginStudent,
  getStudentProfile,
  getStudentSubjects,
  saveStudentSubjects
};