
const mongoose = require("mongoose");

const Assignment = require("../models/Assignment");
const Submission = require("../models/Submission");
const Student = require("../models/Student");
const Result = require("../models/Result");
const TeacherAssignment = require("../models/TeacherAssignment");

const notificationService = require("../services/notificationService");

// --------------------------------------------------
// HELPERS
// --------------------------------------------------

const getStudentFromRequest = async (req) => {
  const identity =
    req.user?._id ||
    req.user?.id ||
    req.user?.sub;

  let student = null;

  if (identity && mongoose.Types.ObjectId.isValid(identity)) {
    student = await Student.findById(identity);
  }

  if (!student && req.user?.studentId) {
    student = await Student.findOne({
      studentId: req.user.studentId,
    });
  }

  return student;
};

const studentCanAccessAssignment = (student, assignment) => {
  const fields = [
    "institutionCode",
    "course",
    "academicYear",
    "semester",
    "section",
  ];

  return fields.every((field) => {
    const studentValue = String(student[field] ?? "")
      .trim()
      .toLowerCase();

    const assignmentValue = String(assignment[field] ?? "")
      .trim()
      .toLowerCase();

    return (
      studentValue !== "" &&
      studentValue === assignmentValue
    );
  });
};

const calculateGrade = (percentage) => {
  if (percentage >= 90) return "A+";
  if (percentage >= 85) return "A";
  if (percentage >= 80) return "A-";
  if (percentage >= 75) return "B+";
  if (percentage >= 70) return "B";
  if (percentage >= 65) return "B-";
  if (percentage >= 60) return "C+";
  if (percentage >= 55) return "C";
  if (percentage >= 50) return "C-";
  return "F";
};

// --------------------------------------------------
// CREATE ASSIGNMENT
// --------------------------------------------------

const createAssignment = async (req, res) => {
  try {
    const {
      subject,
      title,
      description,
      instructions,
      maxMarks,
      submissionDeadline,
      course,
      department,
      academicYear,
      semester,
      section,
      institutionCode,
    } = req.body;

    if (!subject || !title || !submissionDeadline) {
      return res.status(400).json({
        success: false,
        message: "Subject, title and deadline are required.",
      });
    }

    if (!course || !section || !academicYear || !semester) {
      return res.status(400).json({
        success: false,
        message: "Course, section, academic year and semester are required.",
      });
    }

    const deadline = new Date(submissionDeadline);

    if (Number.isNaN(deadline.getTime())) {
      return res.status(400).json({
        success: false,
        message: "Invalid submission deadline.",
      });
    }

    const teacher = req.teacher || req.admin;

    if (!teacher) {
      return res.status(401).json({
        success: false,
        message: "Teacher or admin authentication required.",
      });
    }

    const instCode = String(
      teacher.institutionCode || institutionCode || ""
    ).trim().toUpperCase();

    if (!instCode) {
      return res.status(400).json({
        success: false,
        message: "Institution code is required.",
      });
    }

    const teacherObjectId = teacher._id || teacher.id;

    if (!teacherObjectId) {
      return res.status(400).json({
        success: false,
        message: "Invalid teacher identity.",
      });
    }

    if (!req.admin) {
      const teacherAssignment = await TeacherAssignment.findOne({
        teacher: teacherObjectId,
        institutionCode: instCode,
        course,
        section,
        academicYear,
        semester,
        subject,
        status: "Active",
      });

      if (!teacherAssignment) {
        return res.status(403).json({
          success: false,
          message: "You are not assigned to this class, section and subject.",
        });
      }
    }

    const assignment = await Assignment.create({
      teacher: teacherObjectId,
      teacherId: teacher.teacherId || String(teacherObjectId),
      institutionCode: instCode,
      subject,
      title,
      description: description || "",
      instructions: instructions || "",
      maxMarks: Number(maxMarks) || 100,
      submissionDeadline: deadline,
      course,
      department: department || teacher.department,
      academicYear,
      semester,
      section,
      status: "Active",
    });

    // Notifications are optional; assignment creation must not fail
    // if notification delivery fails.
    try {
      const students = await Student.find({
        institutionCode: instCode,
        course,
        academicYear,
        semester,
        section,
        status: "Active",
      }).select("_id firstName lastName");

      for (const student of students) {
        await notificationService.sendAssignmentNotification(
          student,
          assignment
        );
      }
    } catch (notificationError) {
      console.error(
        "Assignment notification error:",
        notificationError
      );
    }

    return res.status(201).json({
      success: true,
      message: "Assignment created successfully.",
      assignment,
    });
  } catch (error) {
    console.error("Create assignment error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create assignment.",
    });
  }
};

// --------------------------------------------------
// GET TEACHER ASSIGNMENTS
// --------------------------------------------------

const getTeacherAssignments = async (req, res) => {
  try {
    const teacher = req.teacher || req.admin;

    if (!teacher) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const filter = {
      teacher: teacher._id || teacher.id,
      institutionCode: teacher.institutionCode,
    };

    if (req.query.status) {
      filter.status = req.query.status;
    }

    const assignments = await Assignment.find(filter)
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: assignments.length,
      assignments,
    });
  } catch (error) {
    console.error("Get teacher assignments error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch teacher assignments.",
    });
  }
};

// --------------------------------------------------
// GET STUDENT ASSIGNMENTS
// --------------------------------------------------

const getStudentAssignments = async (req, res) => {
  try {
    const student = await getStudentFromRequest(req);

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student account not found.",
      });
    }

    const requiredFields = [
      "institutionCode",
      "course",
      "academicYear",
      "semester",
      "section",
    ];

    const missingFields = requiredFields.filter(
      (field) =>
        student[field] === undefined ||
        student[field] === null ||
        String(student[field]).trim() === ""
    );

    if (missingFields.length) {
      return res.status(400).json({
        success: false,
        message: "Student class information is incomplete.",
        missingFields,
      });
    }

    const assignments = await Assignment.find({
      institutionCode: String(student.institutionCode)
        .trim()
        .toUpperCase(),
      course: String(student.course).trim(),
      academicYear: String(student.academicYear).trim(),
      semester: String(student.semester).trim(),
      section: String(student.section).trim(),
      status: "Active",
    })
      .populate("teacher", "firstName lastName teacherId")
      .sort({ createdAt: -1 })
      .lean();

    const assignmentIds = assignments.map(
      (assignment) => assignment._id
    );

    const submissions = await Submission.find({
      student: student._id,
      assignment: { $in: assignmentIds },
    }).lean();

    const submissionMap = new Map(
      submissions.map((submission) => [
        String(submission.assignment),
        submission,
      ])
    );

    const result = assignments.map((assignment) => {
      const submission = submissionMap.get(
        String(assignment._id)
      );

      return {
        ...assignment,
        id: assignment._id,
        deadline: assignment.submissionDeadline,
        submitted: Boolean(submission),
        submissionStatus:
          submission?.status || "Not Submitted",
        submittedAt: submission?.submittedAt || null,
        marks: submission?.marks ?? null,
        grade: submission?.grade || null,
        remarks: submission?.remarks || "",
      };
    });

    return res.status(200).json({
      success: true,
      count: result.length,
      assignments: result,
    });
  } catch (error) {
    console.error("Get student assignments error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch assignments.",
    });
  }
};

// --------------------------------------------------
// GET STUDENT ASSIGNMENT DETAILS
// --------------------------------------------------

const getStudentAssignmentDetails = async (req, res) => {
  try {
    const { assignmentId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(assignmentId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid assignment ID.",
      });
    }

    const student = await getStudentFromRequest(req);

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student account not found.",
      });
    }

    const assignment = await Assignment.findById(assignmentId)
      .populate("teacher", "firstName lastName teacherId")
      .lean();

    if (
      !assignment ||
      assignment.status !== "Active" ||
      !studentCanAccessAssignment(student, assignment)
    ) {
      return res.status(404).json({
        success: false,
        message: "Assignment not found or unavailable.",
      });
    }

    return res.status(200).json({
      success: true,
      assignment,
    });
  } catch (error) {
    console.error("Get student assignment details error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch assignment details.",
    });
  }
};

// --------------------------------------------------
// GET STUDENT'S OWN SUBMISSION
// --------------------------------------------------

const getStudentAssignmentSubmission = async (req, res) => {
  try {
    const { assignmentId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(assignmentId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid assignment ID.",
      });
    }

    const student = await getStudentFromRequest(req);

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student account not found.",
      });
    }

    const assignment = await Assignment.findById(assignmentId);

    if (
      !assignment ||
      !studentCanAccessAssignment(student, assignment)
    ) {
      return res.status(404).json({
        success: false,
        message: "Assignment not found.",
      });
    }

    const submission = await Submission.findOne({
      assignment: assignmentId,
      student: student._id,
    }).lean();

    return res.status(200).json({
      success: true,
      submission: submission || null,
    });
  } catch (error) {
    console.error("Get student submission error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch submission.",
    });
  }
};

// --------------------------------------------------
// GET ASSIGNMENT DETAILS FOR TEACHER
// --------------------------------------------------

const getAssignment = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid assignment ID.",
      });
    }

    const assignment = await Assignment.findById(id)
      .populate("teacher", "firstName lastName teacherId")
      .lean();

    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: "Assignment not found.",
      });
    }

    return res.status(200).json({
      success: true,
      assignment,
    });
  } catch (error) {
    console.error("Get assignment error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch assignment.",
    });
  }
};

// --------------------------------------------------
// GET ASSIGNMENT STUDENTS
// --------------------------------------------------

const getAssignmentStudents = async (req, res) => {
  try {
    const { id } = req.params;
    const teacher = req.teacher || req.admin;

    if (!teacher) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const assignment = await Assignment.findById(id);

    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: "Assignment not found.",
      });
    }

    const teacherId = teacher._id || teacher.id;

    if (
      String(assignment.teacher) !== String(teacherId) &&
      req.admin?.role !== "superadmin"
    ) {
      return res.status(403).json({
        success: false,
        message: "Access denied.",
      });
    }

    const students = await Student.find({
      institutionCode: assignment.institutionCode,
      course: assignment.course,
      academicYear: assignment.academicYear,
      semester: assignment.semester,
      section: assignment.section,
      status: "Active",
    }).select("studentId firstName lastName");

    return res.status(200).json({
      success: true,
      count: students.length,
      students,
    });
  } catch (error) {
    console.error("Get assignment students error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch students.",
    });
  }
};

// --------------------------------------------------
// SUBMIT ASSIGNMENT
// --------------------------------------------------

const submitAssignment = async (req, res) => {
  try {
    const assignmentId = req.params.id;
    const student = await getStudentFromRequest(req);

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student account not found.",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(assignmentId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid assignment ID.",
      });
    }

    const assignment = await Assignment.findById(assignmentId);

    if (
      !assignment ||
      assignment.status !== "Active" ||
      !studentCanAccessAssignment(student, assignment)
    ) {
      return res.status(404).json({
        success: false,
        message: "Assignment not found or unavailable.",
      });
    }

    const submissionText = String(
      req.body.submissionText || ""
    ).trim();

    if (!submissionText && !req.file) {
      return res.status(400).json({
        success: false,
        message: "Enter a response or upload a file.",
      });
    }

    if (req.file) {
      const allowedTypes = [
        "application/pdf",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "text/plain",
        "image/jpeg",
        "image/png",
      ];

      if (!allowedTypes.includes(req.file.mimetype)) {
        return res.status(400).json({
          success: false,
          message: "Invalid file type.",
        });
      }

      if (req.file.size > 10 * 1024 * 1024) {
        return res.status(400).json({
          success: false,
          message: "File size must be less than 10 MB.",
        });
      }
    }

    const existingSubmission = await Submission.findOne({
      assignment: assignmentId,
      student: student._id,
    });

    if (existingSubmission) {
      return res.status(400).json({
        success: false,
        message: "Assignment has already been submitted.",
      });
    }

    const submittedFile = req.file
      ? `/uploads/${req.file.filename}`
      : null;

    const submission = await Submission.create({
      assignment: assignmentId,
      student: student._id,
      studentId: student.studentId,
      institutionCode: assignment.institutionCode,
      submissionText,
      submittedFile,
      submittedAt: new Date(),
      status: "Submitted",
      lateSubmission:
        new Date() > assignment.submissionDeadline,
    });

    return res.status(201).json({
      success: true,
      message: "Assignment submitted successfully.",
      submission,
    });
  } catch (error) {
    console.error("Submit assignment error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to submit assignment.",
    });
  }
};

// --------------------------------------------------
// GRADE SUBMISSION
// --------------------------------------------------

const gradeSubmission = async (req, res) => {
  try {
    const { submissionId } = req.params;
    const { marks, grade, remarks } = req.body;
    const teacher = req.teacher || req.admin;

    if (!teacher) {
      return res.status(401).json({
        success: false,
        message: "Teacher authentication required.",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(submissionId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid submission ID.",
      });
    }

    const submission = await Submission.findById(submissionId)
      .populate("assignment")
      .populate("student");

    if (!submission || !submission.assignment) {
      return res.status(404).json({
        success: false,
        message: "Submission not found.",
      });
    }

    const assignment = submission.assignment;
    const teacherId = teacher._id || teacher.id;

    if (
      String(assignment.teacher) !== String(teacherId) &&
      req.admin?.role !== "superadmin"
    ) {
      return res.status(403).json({
        success: false,
        message: "Access denied.",
      });
    }

    const numericMarks = Number(marks);

    if (
      !Number.isFinite(numericMarks) ||
      numericMarks < 0 ||
      numericMarks > assignment.maxMarks
    ) {
      return res.status(400).json({
        success: false,
        message: `Marks must be between 0 and ${assignment.maxMarks}.`,
      });
    }

    const percentage =
      (numericMarks / assignment.maxMarks) * 100;

    const finalGrade = grade || calculateGrade(percentage);
    const finalRemarks = remarks || "";

    submission.marks = numericMarks;
    submission.grade = finalGrade;
    submission.remarks = finalRemarks;
    submission.status = "Reviewed";
    submission.gradedBy = teacherId;
    submission.gradedByName =
      `${teacher.firstName || ""} ${teacher.lastName || ""}`.trim();

    await submission.save();

    if (submission.student) {
      await Result.findOneAndUpdate(
        {
          student: submission.student._id,
          assessment: assignment._id,
        },
        {
          student: submission.student._id,
          studentId: submission.student.studentId,
          assessment: assignment._id,
          institutionCode: assignment.institutionCode,
          course: assignment.course,
          department: assignment.department,
          academicYear: assignment.academicYear,
          semester: assignment.semester,
          section: assignment.section,
          subject: assignment.subject,
          marksObtained: numericMarks,
          maxMarks: assignment.maxMarks,
          percentage: percentage.toFixed(2),
          grade: finalGrade,
          remarks: finalRemarks,
          examDate: submission.submittedAt,
          gradedBy: teacherId,
          gradedByName: submission.gradedByName,
        },
        { upsert: true, new: true }
      );
    }

    return res.status(200).json({
      success: true,
      message: "Submission graded successfully.",
      submission,
    });
  } catch (error) {
    console.error("Grade submission error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to grade submission.",
    });
  }
};

// --------------------------------------------------
// GET STUDENT RESULTS
// --------------------------------------------------

const getStudentResults = async (req, res) => {
  try {
    const student = await getStudentFromRequest(req);

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student account not found.",
      });
    }

    const results = await Result.find({
      student: student._id,
    })
      .sort({ examDate: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: results.length,
      results,
    });
  } catch (error) {
    console.error("Get student results error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch results.",
    });
  }
};

module.exports = {
  createAssignment,
  getTeacherAssignments,
  getStudentAssignments,
  getStudentAssignmentDetails,
  getStudentAssignmentSubmission,
  getAssignment,
  getAssignmentStudents,
  submitAssignment,
  gradeSubmission,
  getStudentResults,
};
