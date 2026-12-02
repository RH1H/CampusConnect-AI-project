const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const Teacher = require("../models/Teacher");
const Student = require("../models/Student");
const Parent = require("../models/Parent");
const TeacherAssignment = require("../models/TeacherAssignment");
const Subject = require("../models/Subject");
const Announcement = require("../models/Announcement");
const Attendance = require("../models/Attendance"); // Ensure Attendance model is required
const notificationService = require("../utils/notificationService"); // Absolute or relative path to your alert utility

const exactRegex = (value) =>
  new RegExp(
    `^${String(value ?? "")
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
    "i"
  );

// ===================================
// TEACHER REGISTRATION
// ===================================
const registerTeacher = async (req, res) => {
  try {
    const {
      teacherId,
      institutionCode,
      firstName,
      lastName,
      email,
      mobile,
      qualification,
      department,
      subjects,
      password,
      confirmPassword,
      agree,
    } = req.body;

    if (
      !teacherId ||
      !institutionCode ||
      !firstName ||
      !lastName ||
      !email ||
      !mobile ||
      !qualification ||
      !department ||
      !subjects ||
      !password ||
      !confirmPassword
    ) {
      return res.status(400).json({
        success: false,
        message: "Please fill in all required fields.",
      });
    }

    if (!/^[0-9]{10}$/.test(mobile)) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid 10-digit mobile number.",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 8 characters.",
      });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "Passwords do not match.",
      });
    }

    if (agree !== true && agree !== "true") {
      return res.status(400).json({
        success: false,
        message: "Please accept the Terms and Conditions.",
      });
    }

    const subjectList = Array.isArray(subjects)
      ? subjects
      : subjects.split(",").map((subject) => subject.trim());

    const cleanedSubjects = subjectList.filter(Boolean);

    if (cleanedSubjects.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please enter at least one subject.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedTeacherId = teacherId.trim();

    const existingTeacher = await Teacher.findOne({
      $or: [
        { teacherId: normalizedTeacherId },
        { email: normalizedEmail },
      ],
    });

    if (existingTeacher) {
      return res.status(409).json({
        success: false,
        message: "Teacher ID or Email already registered.",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const teacher = await Teacher.create({
      teacherId: normalizedTeacherId,
      institutionCode: institutionCode.trim().toUpperCase(),
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: normalizedEmail,
      mobile,
      qualification,
      department,
      subjects: cleanedSubjects,
      password: hashedPassword,
      termsAccepted: true,
      termsAcceptedAt: new Date(),
      status: "Pending",
    });

    return res.status(201).json({
      success: true,
      message:
        "Teacher registration successful! Your account is waiting for admin approval.",
      teacher: {
        id: teacher._id,
        teacherId: teacher.teacherId,
        firstName: teacher.firstName,
        lastName: teacher.lastName,
        email: teacher.email,
        department: teacher.department,
        status: teacher.status,
      },
    });
  } catch (error) {
    console.error("Teacher registration error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Teacher ID or Email already exists.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Teacher registration failed.",
    });
  }
};

// ===================================
// TEACHER LOGIN
// ===================================
const loginTeacher = async (req, res) => {
  try {
    const { teacherId, password } = req.body;

    if (
      typeof teacherId !== "string" ||
      !teacherId.trim() ||
      typeof password !== "string" ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: "Teacher ID/email and password are required.",
      });
    }

    const loginId = teacherId.trim();

    const teacher = await Teacher.findOne({
      $or: [
        { teacherId: loginId },
        { email: loginId.toLowerCase() },
      ],
    }).select("+password");

    if (!teacher) {
      return res.status(401).json({
        success: false,
        message: "Invalid Teacher ID/email or password.",
      });
    }

    const isPasswordValid = await bcrypt.compare(
      password,
      teacher.password
    );

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: "Invalid Teacher ID/email or password.",
      });
    }

    if (teacher.status === "Pending") {
      return res.status(403).json({
        success: false,
        message: "Your teacher account is awaiting admin approval.",
      });
    }

    if (teacher.status !== "Active") {
      return res.status(403).json({
        success: false,
        message:
          "Your teacher account is inactive. Please contact the administrator.",
      });
    }

    if (!process.env.JWT_SECRET) {
      console.error("JWT_SECRET is missing from environment variables.");

      return res.status(500).json({
        success: false,
        message: "Server authentication configuration error.",
      });
    }

    const token = jwt.sign(
      {
        id: teacher._id,
        teacherId: teacher.teacherId,
        role: "teacher",
      },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );

    return res.status(200).json({
      success: true,
      message: "Teacher login successful.",
      token,
      teacher: {
        id: teacher._id,
        teacherId: teacher.teacherId,
        institutionCode: teacher.institutionCode,
        firstName: teacher.firstName,
        lastName: teacher.lastName,
        email: teacher.email,
        mobile: teacher.mobile,
        dateOfBirth: teacher.dateOfBirth,
        gender: teacher.gender,
        qualification: teacher.qualification,
        department: teacher.department,
        subjects: teacher.subjects,
        status: teacher.status,
      },
    });
  } catch (error) {
    console.error("Teacher login error:", error);

    return res.status(500).json({
      success: false,
      message: "Teacher login failed. Please try again.",
    });
  }
};

// ===================================
// GET LOGGED-IN TEACHER PROFILE
// ===================================
const getTeacherProfile = async (req, res) => {
  try {
    const teacher = req.teacher;

    if (!teacher) {
      return res.status(404).json({
        success: false,
        message: "Teacher profile not found.",
      });
    }

    return res.status(200).json({
      success: true,
      teacher,
    });
  } catch (error) {
    console.error("Get teacher profile error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch teacher profile.",
    });
  }
};

// ===================================
// UPDATE LOGGED-IN TEACHER PROFILE
// ===================================
const updateTeacherProfile = async (req, res) => {
  try {
    const {
      firstName,
      lastName,
      email,
      mobile,
      dateOfBirth,
      gender,
      qualification,
      department,
      subjects,
    } = req.body || {};

    if (
      !firstName?.trim() ||
      !lastName?.trim() ||
      !email?.trim() ||
      !mobile?.trim() ||
      !qualification?.trim() ||
      !department?.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Please complete all required profile fields.",
      });
    }

    if (!/^[0-9]{10}$/.test(mobile.trim())) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid 10-digit mobile number.",
      });
    }

    const cleanedSubjects = (
      Array.isArray(subjects)
        ? subjects
        : String(subjects || "").split(",")
    )
      .map((s) => String(s).trim())
      .filter(Boolean);

    if (cleanedSubjects.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please provide at least one subject.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const duplicate = await Teacher.findOne({
      email: normalizedEmail,
      _id: { $ne: req.teacher._id },
    });

    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: "This email is already in use by another teacher.",
      });
    }

    const updates = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: normalizedEmail,
      mobile: mobile.trim(),
      qualification: qualification.trim(),
      department: department.trim(),
      subjects: cleanedSubjects,
    };

    if (dateOfBirth !== undefined) {
      updates.dateOfBirth = dateOfBirth ? new Date(dateOfBirth) : null;
    }

    if (gender !== undefined && ["", "Male", "Female", "Other"].includes(gender)) {
      updates.gender = gender;
    }

    const updated = await Teacher.findByIdAndUpdate(req.teacher._id, updates, {
      new: true,
      runValidators: true,
    }).select("-password");

    return res.status(200).json({
      success: true,
      message: "Teacher profile updated successfully.",
      teacher: updated,
    });
  } catch (error) {
    console.error("Update teacher profile error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update teacher profile.",
    });
  }
};

// ===================================
// GET STUDENTS ENROLLED IN TEACHER'S
// ASSIGNED CLASSES / SUBJECTS
// ===================================
const getTeacherStudents = async (req, res) => {
  try {
    const teacher = req.teacher;

    if (!teacher || !teacher.institutionCode) {
      return res.status(400).json({
        success: false,
        message: "Teacher institution information is missing.",
      });
    }

    const institutionRegex = exactRegex(teacher.institutionCode);

    const assignments = await TeacherAssignment.find({
      teacher: teacher._id,
      institutionCode: institutionRegex,
      status: "Active",
    }).lean();

    if (assignments.length === 0) {
      return res.status(200).json({
        success: true,
        totalStudents: 0,
        students: [],
        message: "You currently have no active subject assignments.",
      });
    }

    const enrollmentGroups = [];

    for (const assignment of assignments) {
      const subjects = await Subject.find({
        institutionCode: institutionRegex,
        course: exactRegex(assignment.course),
        academicYear: exactRegex(assignment.academicYear),
        semester: exactRegex(assignment.semester),
        status: "Active",
      })
        .select("_id name code subjectType")
        .lean();

      const matchingSubjects = subjects.filter(
        (subject) =>
          subject.name.trim().toLowerCase() ===
          assignment.subject.trim().toLowerCase()
      );

      const subjectIds = matchingSubjects.map((subject) => subject._id);
      const isElective = matchingSubjects.some(
        (subject) => subject.subjectType === "Elective"
      );

      enrollmentGroups.push({
        course: assignment.course,
        department: assignment.department,
        academicYear: assignment.academicYear,
        semester: assignment.semester,
        section: assignment.section,
        subject: assignment.subject,
        subjectCode: matchingSubjects[0]?.code || "",
        subjectIds,
        isElective,
      });
    }

    const studentConditions = enrollmentGroups.map((group) => {
      const base = {
        course: exactRegex(group.course),
        academicYear: exactRegex(group.academicYear),
        semester: exactRegex(group.semester),
        section: exactRegex(group.section),
      };

      if (group.isElective && group.subjectIds.length > 0) {
        return {
          ...base,
          selectedSubjects: { $in: group.subjectIds },
        };
      }

      if (group.subjectIds.length > 0 && group.department) {
        return {
          ...base,
          $or: [
            { selectedSubjects: { $in: group.subjectIds } },
            { department: exactRegex(group.department) },
          ],
        };
      }

      if (group.subjectIds.length > 0) {
        return {
          ...base,
          selectedSubjects: { $in: group.subjectIds },
        };
      }

      return {
        ...base,
        ...(group.department ? { department: exactRegex(group.department) } : {}),
      };
    });

    const students = await Student.find({
      institutionCode: institutionRegex,
      status: "Active",
      $or: studentConditions,
    })
      .select(
        "studentId firstName lastName email mobileNumber institutionCode course department academicYear semester section status profilePicture selectedSubjects"
      )
      .populate("selectedSubjects", "name code")
      .sort({ firstName: 1 })
      .lean();

    const formattedStudents = students.map((student) => {
      const enrolledSubjects = [];

      for (const group of enrollmentGroups) {
        const sameAcademicGroup =
          student.course.trim().toLowerCase() === group.course.trim().toLowerCase() &&
          student.academicYear.trim().toLowerCase() === group.academicYear.trim().toLowerCase() &&
          student.semester.trim().toLowerCase() === group.semester.trim().toLowerCase() &&
          student.section.trim().toLowerCase() === group.section.trim().toLowerCase();

        if (!sameAcademicGroup) {
          continue;
        }

        const selectedSubjectIds = (student.selectedSubjects || []).map(
          (subject) => subject._id.toString()
        );

        const matchedBySubject = group.subjectIds.some((id) =>
          selectedSubjectIds.includes(id.toString())
        );

        const matchedByDepartment =
          !group.isElective &&
          group.department &&
          student.department.trim().toLowerCase() ===
            group.department.trim().toLowerCase();

        if (!matchedBySubject && !matchedByDepartment) {
          continue;
        }

        if (
          !enrolledSubjects.some(
            (item) =>
              item.name.trim().toLowerCase() ===
              group.subject.trim().toLowerCase()
          )
        ) {
          enrolledSubjects.push({
            name: group.subject,
            code: group.subjectCode,
          });
        }
      }

      return {
        ...student,
        name: `${student.firstName} ${student.lastName}`.trim(),
        selectedSubjects: enrolledSubjects,
        enrolledSubjects,
      };
    });

    return res.status(200).json({
      success: true,
      totalStudents: formattedStudents.length,
      students: formattedStudents,
    });
  } catch (error) {
    console.error("Get teacher students error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve students.",
      error:
        process.env.NODE_ENV === "development"
          ? error.message
          : undefined,
    });
  }
};

// ===================================
// SUBMIT ATTENDANCE & TRIGGER ABSENCE ALERTS
// ===================================
const submitAttendance = async (req, res) => {
  try {
    const { records, course, semester, section, subject, date } = req.body;

    if (!Array.isArray(records) || records.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Attendance records array is required.",
      });
    }

    const attendanceDate = date ? new Date(date) : new Date();

    for (const record of records) {
      const { studentId, status } = record; // record contains student's mongo ID or studentId string and status ("Present" or "Absent")

      // 1. Save or update attendance log in database
      await Attendance.findOneAndUpdate(
        {
          student: studentId,
          subject: subject,
          date: {
            $gte: new Date(attendanceDate.setHours(0, 0, 0, 0)),
            $lt: new Date(attendanceDate.setHours(23, 59, 59, 999)),
          },
        },
        {
          teacher: req.teacher._id,
          institutionCode: req.teacher.institutionCode,
          course,
          semester,
          section,
          subject,
          status,
          date: attendanceDate,
        },
        { upsert: true, new: true, runValidators: true }
      );

      // 2. If student is ABSENT, instantly notify parents via Email and SMS
      if (status === "Absent") {
        const student = await Student.findById(studentId);
        if (student) {
          const parent = await Parent.findOne({ student: student._id });
          if (parent) {
            await notificationService.sendAbsenceAlert({
              parentEmail: parent.email,
              parentMobile: parent.mobile,
              studentName: `${student.firstName} ${student.lastName}`,
              className: `${subject} (${course} - Section ${section})`,
              date: attendanceDate,
            });
          }
        }
      }
    }

    return res.status(200).json({
      success: true,
      message: "Attendance successfully saved and parent absence notices dispatched.",
    });
  } catch (error) {
    console.error("Submit attendance error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to save attendance records.",
    });
  }
};

// ===================================
// TEACHER ANNOUNCEMENTS CRUD
// ===================================
const getTeacherAnnouncements = async (req, res) => {
  try {
    const announcements = await Announcement.find({
      teacher: req.teacher._id,
    })
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: announcements.length,
      announcements,
    });
  } catch (error) {
    console.error("Get teacher announcements error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch announcements.",
    });
  }
};

const createTeacherAnnouncement = async (req, res) => {
  try {
    const { title, description, date } = req.body || {};

    if (!title?.trim() || !description?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Title and description are required.",
      });
    }

    const announcement = await Announcement.create({
      teacher: req.teacher._id,
      institutionCode: String(req.teacher.institutionCode || "").toUpperCase(),
      title: title.trim(),
      description: description.trim(),
      date: date || new Date().toISOString().split("T")[0],
    });

    return res.status(201).json({
      success: true,
      message: "Announcement created successfully.",
      announcement,
    });
  } catch (error) {
    console.error("Create teacher announcement error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create announcement.",
    });
  }
};

const updateTeacherAnnouncement = async (req, res) => {
  try {
    const { id } = req.params;
    const { title, description, date } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid announcement ID.",
      });
    }

    if (!title?.trim() || !description?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Title and description are required.",
      });
    }

    const announcement = await Announcement.findOneAndUpdate(
      { _id: id, teacher: req.teacher._id },
      {
        title: title.trim(),
        description: description.trim(),
        ...(date ? { date } : {}),
      },
      { new: true, runValidators: true }
    );

    if (!announcement) {
      return res.status(404).json({
        success: false,
        message: "Announcement not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Announcement updated successfully.",
      announcement,
    });
  } catch (error) {
    console.error("Update teacher announcement error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update announcement.",
    });
  }
};

const deleteTeacherAnnouncement = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid announcement ID.",
      });
    }

    const deleted = await Announcement.findOneAndDelete({
      _id: id,
      teacher: req.teacher._id,
    });

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Announcement not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Announcement deleted successfully.",
    });
  } catch (error) {
    console.error("Delete teacher announcement error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete announcement.",
    });
  }
};

module.exports = {
  registerTeacher,
  loginTeacher,
  getTeacherProfile,
  updateTeacherProfile,
  getTeacherStudents,
  submitAttendance, // Added attendance submission export
  getTeacherAnnouncements,
  createTeacherAnnouncement,
  updateTeacherAnnouncement,
  deleteTeacherAnnouncement,
};