const fs = require("fs");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

const Admin = require("../models/Admin");
const Assignment = require("../models/Assignment");
const Parent = require("../models/Parent");
const Result = require("../models/Result");
const Student = require("../models/Student");
const Subject = require("../models/Subject");
const Submission = require("../models/Submission");
const Teacher = require("../models/Teacher");
const TeacherAssignment = require("../models/TeacherAssignment");

const notificationService = require("../services/notificationService");
const {
  assessAndPersistStudentRisk,
} = require("../services/riskAssessmentService");
const {
  resolvePrivateSubmissionPath,
  resolveLegacyUploadPath,
  safeDeleteAssignmentFile,
  sanitizeOriginalFileName,
  isPreviewableMimeType,
} = require("../middleware/assignmentUpload");

// --------------------------------------------------
// HELPERS
// --------------------------------------------------

const escapeRegex = (val) =>
  String(val ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const exactRegex = (val) =>
  new RegExp(`^${escapeRegex(String(val ?? "").trim())}$`, "i");

const normalizeLower = (val) => String(val ?? "").trim().toLowerCase();

const round2 = (num) => Number((Number(num) || 0).toFixed(2));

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

const getStudentFromRequest = async (req) => {
  const identity = req.user?._id || req.user?.id || req.user?.sub;
  let student = null;

  if (identity && mongoose.Types.ObjectId.isValid(identity)) {
    student = await Student.findById(identity);
  }

  if (!student && req.user?.studentId) {
    student = await Student.findOne({ studentId: req.user.studentId });
  }

  if (!student || student.status !== "Active") {
    return null;
  }

  return student;
};

const getEligibleStudentsForAssignment = async (assignment) => {
  const subjects = await Subject.find({
    institutionCode: exactRegex(assignment.institutionCode),
    course: exactRegex(assignment.course),
    academicYear: exactRegex(assignment.academicYear),
    semester: exactRegex(assignment.semester),
    status: "Active",
  })
    .select("_id name subjectType")
    .lean();

  const matchingSubjects = subjects.filter(
    (s) => normalizeLower(s.name) === normalizeLower(assignment.subject)
  );
  const subjectIds = matchingSubjects.map((s) => s._id);
  const isElective = matchingSubjects.some((s) => s.subjectType === "Elective");

  const query = {
    institutionCode: exactRegex(assignment.institutionCode),
    course: exactRegex(assignment.course),
    academicYear: exactRegex(assignment.academicYear),
    semester: exactRegex(assignment.semester),
    section: exactRegex(assignment.section),
    status: "Active",
  };

  if (isElective && subjectIds.length > 0) {
    query.selectedSubjects = { $in: subjectIds };
  } else if (subjectIds.length > 0 && assignment.department) {
    query.$or = [
      { selectedSubjects: { $in: subjectIds } },
      { department: exactRegex(assignment.department) },
      { selectedSubjects: { $size: 0 } },
    ];
  } else if (subjectIds.length > 0) {
    query.$or = [
      { selectedSubjects: { $in: subjectIds } },
      { selectedSubjects: { $size: 0 } },
    ];
  } else if (assignment.department) {
    query.department = exactRegex(assignment.department);
  }

  return Student.find(query)
    .select(
      "_id studentId firstName lastName email course department academicYear semester section selectedSubjects"
    )
    .sort({ firstName: 1, lastName: 1 })
    .lean();
};

const studentCanAccessAssignment = async (student, assignment) => {
  if (!student || student.status !== "Active" || !assignment) {
    return false;
  }

  const fields = [
    "institutionCode",
    "course",
    "academicYear",
    "semester",
    "section",
  ];

  const cohortMatches = fields.every((field) => {
    const sVal = normalizeLower(student[field]);
    const aVal = normalizeLower(assignment[field]);
    return sVal !== "" && sVal === aVal;
  });

  if (!cohortMatches) {
    return false;
  }

  const subjects = await Subject.find({
    institutionCode: exactRegex(assignment.institutionCode),
    course: exactRegex(assignment.course),
    academicYear: exactRegex(assignment.academicYear),
    semester: exactRegex(assignment.semester),
    status: "Active",
  })
    .select("_id name subjectType")
    .lean();

  const matchingSubjects = subjects.filter(
    (s) => normalizeLower(s.name) === normalizeLower(assignment.subject)
  );

  if (!matchingSubjects.length) {
    return (
      !assignment.department ||
      normalizeLower(student.department) === normalizeLower(assignment.department)
    );
  }

  const selectedIds = new Set(
    (student.selectedSubjects || []).map((id) => String(id?._id || id))
  );
  const isElective = matchingSubjects.some((s) => s.subjectType === "Elective");
  const isEnrolledInSubject = matchingSubjects.some((s) =>
    selectedIds.has(String(s._id))
  );

  if (isElective) {
    return isEnrolledInSubject;
  }

  return (
    isEnrolledInSubject ||
    selectedIds.size === 0 ||
    normalizeLower(student.department) === normalizeLower(assignment.department)
  );
};

const teacherCanManageAssignment = (teacher, assignment, adminUser = null) => {
  if (adminUser?.role === "superadmin") return true;
  if (!teacher || !assignment) return false;
  const teacherId = String(teacher._id || teacher.id || "");
  const sameTeacher = String(assignment.teacher) === teacherId;
  const sameInst =
    normalizeLower(teacher.institutionCode) ===
    normalizeLower(assignment.institutionCode);
  return sameTeacher && sameInst;
};

const formatSubmissionForResponse = (sub, assignment = null) => {
  if (!sub) return null;
  const maxMarks = assignment?.maxMarks ?? sub.maxMarks ?? 100;
  const feedback = sub.teacherRemarks || sub.feedback || sub.remarks || "";
  const hasAttachment = Boolean(sub.attachmentFileKey || sub.submittedFile);
  const downloadEndpoint = hasAttachment
    ? `/api/assignments/submissions/${sub._id}/file`
    : null;

  return {
    ...sub,
    maxMarks,
    feedback,
    teacherRemarks: feedback,
    remarks: feedback,
    hasAttachment,
    attachmentName:
      sub.attachmentOriginalName ||
      (sub.submittedFile ? String(sub.submittedFile).split("/").pop() : ""),
    attachmentMimeType: sub.attachmentMimeType || "",
    attachmentSize: sub.attachmentSize || 0,
    isPreviewable: Boolean(
      hasAttachment && isPreviewableMimeType(sub.attachmentMimeType)
    ),
    downloadUrl: downloadEndpoint,
    submittedFile: downloadEndpoint || sub.submittedFile || null,
    evaluatedByName: sub.evaluatedByName || sub.gradedByName || "",
    evaluatedAt:
      sub.evaluatedAt || (sub.status === "Reviewed" ? sub.updatedAt : null),
  };
};

const computeAssignmentStats = (eligibleStudents, submissions) => {
  const totalEligible = eligibleStudents.length;
  const subByStudentId = new Map(
    submissions.map((s) => [String(s.student?._id || s.student), s])
  );

  let submittedCount = 0;
  let lateCount = 0;
  let pendingEvaluationCount = 0;
  let reviewedCount = 0;
  const evaluatedMarks = [];

  for (const sub of submissions) {
    submittedCount += 1;
    if (sub.lateSubmission || sub.status === "Late") {
      lateCount += 1;
    }
    if (sub.status === "Reviewed") {
      reviewedCount += 1;
      if (
        sub.marks !== null &&
        sub.marks !== undefined &&
        Number.isFinite(Number(sub.marks))
      ) {
        evaluatedMarks.push(Number(sub.marks));
      }
    } else {
      pendingEvaluationCount += 1;
    }
  }

  const notSubmittedCount = Math.max(0, totalEligible - subByStudentId.size);
  const averageMarks =
    evaluatedMarks.length > 0
      ? round2(
          evaluatedMarks.reduce((sum, m) => sum + m, 0) / evaluatedMarks.length
        )
      : null;

  return {
    totalEligible,
    submittedCount,
    notSubmittedCount,
    lateCount,
    pendingEvaluationCount,
    reviewedCount,
    averageMarks,
  };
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
      allowResubmission,
      course,
      department,
      academicYear,
      semester,
      section,
      institutionCode,
    } = req.body || {};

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

    const numericMaxMarks = Number(maxMarks ?? 100);
    if (!Number.isFinite(numericMaxMarks) || numericMaxMarks < 1) {
      return res.status(400).json({
        success: false,
        message: "Maximum marks must be at least 1.",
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
    )
      .trim()
      .toUpperCase();

    if (!instCode) {
      return res.status(400).json({
        success: false,
        message: "Institution code is required.",
      });
    }

    const teacherObjectId = teacher._id || teacher.id;
    let resolvedTeacherAssignmentId = null;

    if (!req.admin) {
      const teacherAssignment = await TeacherAssignment.findOne({
        teacher: teacherObjectId,
        institutionCode: exactRegex(instCode),
        course: exactRegex(course),
        section: exactRegex(section),
        academicYear: exactRegex(academicYear),
        semester: exactRegex(semester),
        subject: exactRegex(subject),
        status: "Active",
      }).lean();

      if (!teacherAssignment) {
        return res.status(403).json({
          success: false,
          message: "You are not assigned to this class, section and subject.",
        });
      }
      resolvedTeacherAssignmentId = teacherAssignment._id;
    }

    const assignment = await Assignment.create({
      teacher: teacherObjectId,
      teacherId: teacher.teacherId || String(teacherObjectId),
      teacherAssignment: resolvedTeacherAssignmentId,
      institutionCode: instCode,
      subject: String(subject).trim(),
      title: String(title).trim(),
      description: String(description || "").trim(),
      instructions: String(instructions || "").trim(),
      maxMarks: numericMaxMarks,
      submissionDeadline: deadline,
      allowResubmission: Boolean(allowResubmission),
      course: String(course).trim(),
      department: String(department || teacher.department || "").trim(),
      academicYear: String(academicYear).trim(),
      semester: String(semester).trim(),
      section: String(section).trim(),
      status: "Active",
    });

    try {
      const eligibleStudents = await getEligibleStudentsForAssignment(assignment);
      await notificationService.sendAssignmentCreatedNotifications({
        assignment,
        students: eligibleStudents,
        teacher,
      });
    } catch (notificationError) {
      console.error("Assignment notification error:", notificationError.message);
    }

    return res.status(201).json({
      success: true,
      message: "Assignment created successfully.",
      assignment: {
        ...assignment.toObject(),
        stats: {
          totalEligible: 0,
          submittedCount: 0,
          notSubmittedCount: 0,
          lateCount: 0,
          pendingEvaluationCount: 0,
          reviewedCount: 0,
          averageMarks: null,
        },
      },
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
// GET TEACHER ASSIGNMENTS (WITH SUBMISSION STATS)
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
      institutionCode: exactRegex(teacher.institutionCode),
    };

    if (req.query.status && req.query.status !== "all") {
      filter.status = req.query.status;
    }

    const assignments = await Assignment.find(filter)
      .sort({ createdAt: -1 })
      .lean();

    const assignmentIds = assignments.map((a) => a._id);
    const submissions = assignmentIds.length
      ? await Submission.find({ assignment: { $in: assignmentIds } })
          .select("assignment student status lateSubmission marks")
          .lean()
      : [];

    const submissionsByAssignment = new Map();
    for (const sub of submissions) {
      const key = String(sub.assignment);
      if (!submissionsByAssignment.has(key)) {
        submissionsByAssignment.set(key, []);
      }
      submissionsByAssignment.get(key).push(sub);
    }

    let totalSubmissions = 0;
    let totalPendingEvaluations = 0;
    let totalReviewedSubmissions = 0;
    let totalLateSubmissions = 0;

    const enrichedAssignments = await Promise.all(
      assignments.map(async (assignment) => {
        const eligibleStudents = await getEligibleStudentsForAssignment(assignment);
        const asgSubmissions =
          submissionsByAssignment.get(String(assignment._id)) || [];
        const stats = computeAssignmentStats(eligibleStudents, asgSubmissions);

        totalSubmissions += stats.submittedCount;
        totalPendingEvaluations += stats.pendingEvaluationCount;
        totalReviewedSubmissions += stats.reviewedCount;
        totalLateSubmissions += stats.lateCount;

        return {
          ...assignment,
          stats,
          eligibleCount: stats.totalEligible,
          submissionCount: stats.submittedCount,
          reviewedCount: stats.reviewedCount,
          pendingEvaluationCount: stats.pendingEvaluationCount,
          lateCount: stats.lateCount,
          averageMarks: stats.averageMarks,
        };
      })
    );

    const summary = {
      totalAssignments: enrichedAssignments.length,
      activeAssignments: enrichedAssignments.filter(
        (a) => a.status === "Active"
      ).length,
      totalSubmissions,
      pendingEvaluations: totalPendingEvaluations,
      reviewedSubmissions: totalReviewedSubmissions,
      lateSubmissions: totalLateSubmissions,
    };

    return res.status(200).json({
      success: true,
      count: enrichedAssignments.length,
      summary,
      assignments: enrichedAssignments,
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
// GET ASSIGNMENT SUBMISSIONS (TEACHER)
// --------------------------------------------------

const getAssignmentSubmissions = async (req, res) => {
  try {
    const assignmentId = req.params.assignmentId || req.params.id;
    const teacher = req.teacher || req.admin;

    if (!teacher) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(assignmentId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid assignment ID.",
      });
    }

    const assignment = await Assignment.findById(assignmentId).lean();
    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: "Assignment not found.",
      });
    }

    if (!teacherCanManageAssignment(teacher, assignment, req.admin)) {
      return res.status(403).json({
        success: false,
        message: "Access denied. You cannot manage submissions for this assignment.",
      });
    }

    const [eligibleStudents, rawSubmissions] = await Promise.all([
      getEligibleStudentsForAssignment(assignment),
      Submission.find({ assignment: assignment._id })
        .populate("student", "studentId firstName lastName email")
        .populate("evaluatedBy", "firstName lastName teacherId")
        .sort({ submittedAt: -1 })
        .lean(),
    ]);

    const stats = computeAssignmentStats(eligibleStudents, rawSubmissions);
    const subByStudentId = new Map();

    const formattedSubmissions = rawSubmissions.map((sub) => {
      const formatted = formatSubmissionForResponse(sub, assignment);
      const stuObj = sub.student || {};
      const studentName =
        `${stuObj.firstName || ""} ${stuObj.lastName || ""}`.trim() ||
        sub.studentId;
      subByStudentId.set(String(stuObj._id || sub.student), formatted);
      return {
        ...formatted,
        studentName,
        studentRegistrationId: stuObj.studentId || sub.studentId,
        studentEmail: stuObj.email || "",
      };
    });

    const notSubmittedRows = eligibleStudents
      .filter((st) => !subByStudentId.has(String(st._id)))
      .map((st) => ({
        _id: `unsubmitted-${st._id}`,
        assignment: assignment._id,
        student: {
          _id: st._id,
          studentId: st.studentId,
          firstName: st.firstName,
          lastName: st.lastName,
          email: st.email || "",
        },
        studentName: `${st.firstName || ""} ${st.lastName || ""}`.trim(),
        studentRegistrationId: st.studentId,
        studentId: st.studentId,
        studentEmail: st.email || "",
        status: "Not Submitted",
        submittedAt: null,
        lateSubmission: false,
        submissionText: "",
        hasAttachment: false,
        attachmentName: "",
        downloadUrl: null,
        submittedFile: null,
        marks: null,
        maxMarks: assignment.maxMarks,
        grade: null,
        feedback: "",
        teacherRemarks: "",
        evaluatedAt: null,
        evaluatedByName: "",
        isPlaceholder: true,
      }));

    const filterParam = normalizeLower(req.query.filter || "all");
    let combined = [...formattedSubmissions, ...notSubmittedRows];

    if (filterParam === "submitted") {
      combined = combined.filter(
        (r) =>
          r.status === "Submitted" ||
          r.status === "Late" ||
          r.status === "Reviewed"
      );
    } else if (
      filterParam === "not_submitted" ||
      filterParam === "not submitted"
    ) {
      combined = combined.filter((r) => r.status === "Not Submitted");
    } else if (
      filterParam === "pending" ||
      filterParam === "pending_evaluation"
    ) {
      combined = combined.filter(
        (r) => r.status === "Submitted" || r.status === "Late"
      );
    } else if (filterParam === "reviewed") {
      combined = combined.filter((r) => r.status === "Reviewed");
    } else if (filterParam === "late") {
      combined = combined.filter(
        (r) => Boolean(r.lateSubmission) || r.status === "Late"
      );
    }

    return res.status(200).json({
      success: true,
      assignment,
      stats,
      count: combined.length,
      submissions: combined,
    });
  } catch (error) {
    console.error("Get assignment submissions error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch assignment submissions.",
    });
  }
};

// --------------------------------------------------
// GET ASSIGNMENT ROSTER (ELIGIBLE STUDENTS + STATUS)
// --------------------------------------------------

const getAssignmentStudents = async (req, res) => {
  try {
    const assignmentId = req.params.assignmentId || req.params.id;
    const teacher = req.teacher || req.admin;

    if (!teacher) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(assignmentId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid assignment ID.",
      });
    }

    const assignment = await Assignment.findById(assignmentId).lean();
    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: "Assignment not found.",
      });
    }

    if (!teacherCanManageAssignment(teacher, assignment, req.admin)) {
      return res.status(403).json({
        success: false,
        message: "Access denied.",
      });
    }

    const [eligibleStudents, submissions] = await Promise.all([
      getEligibleStudentsForAssignment(assignment),
      Submission.find({ assignment: assignment._id }).lean(),
    ]);

    const subMap = new Map(
      submissions.map((s) => [
        String(s.student),
        formatSubmissionForResponse(s, assignment),
      ])
    );

    const roster = eligibleStudents.map((st) => {
      const sub = subMap.get(String(st._id));
      return {
        _id: st._id,
        studentId: st.studentId,
        firstName: st.firstName,
        lastName: st.lastName,
        email: st.email || "",
        course: st.course,
        section: st.section,
        submissionId: sub?._id || null,
        submissionStatus: sub?.status || "Not Submitted",
        submittedAt: sub?.submittedAt || null,
        lateSubmission: Boolean(sub?.lateSubmission),
        marks: sub?.marks ?? null,
        grade: sub?.grade || null,
      };
    });

    const stats = computeAssignmentStats(eligibleStudents, submissions);

    return res.status(200).json({
      success: true,
      count: roster.length,
      stats,
      students: roster,
      roster,
    });
  } catch (error) {
    console.error("Get assignment roster error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch eligible students.",
    });
  }
};

// --------------------------------------------------
// GET SINGLE SUBMISSION DETAILS
// --------------------------------------------------

const getSubmissionById = async (req, res) => {
  try {
    const { submissionId } = req.params;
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
      .populate("student", "studentId firstName lastName email course semester section")
      .populate("evaluatedBy", "firstName lastName teacherId")
      .lean();

    if (!submission || !submission.assignment) {
      return res.status(404).json({
        success: false,
        message: "Submission not found.",
      });
    }

    if (!teacherCanManageAssignment(teacher, submission.assignment, req.admin)) {
      return res.status(403).json({
        success: false,
        message: "Access denied.",
      });
    }

    return res.status(200).json({
      success: true,
      submission: formatSubmissionForResponse(submission, submission.assignment),
    });
  } catch (error) {
    console.error("Get submission detail error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load submission.",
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
        message: "Active student account not found.",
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

    const rawAssignments = await Assignment.find({
      institutionCode: exactRegex(student.institutionCode),
      course: exactRegex(student.course),
      academicYear: exactRegex(student.academicYear),
      semester: exactRegex(student.semester),
      section: exactRegex(student.section),
      status: "Active",
    })
      .populate("teacher", "firstName lastName teacherId")
      .sort({ createdAt: -1 })
      .lean();

    const eligibleAssignments = [];
    for (const asg of rawAssignments) {
      if (await studentCanAccessAssignment(student, asg)) {
        eligibleAssignments.push(asg);
      }
    }

    const assignmentIds = eligibleAssignments.map((a) => a._id);
    const submissions = assignmentIds.length
      ? await Submission.find({
          student: student._id,
          assignment: { $in: assignmentIds },
        }).lean()
      : [];

    const submissionMap = new Map(
      submissions.map((sub) => [String(sub.assignment), sub])
    );

    const now = new Date();
    const result = eligibleAssignments.map((assignment) => {
      const sub = submissionMap.get(String(assignment._id));
      const formattedSub = sub
        ? formatSubmissionForResponse(sub, assignment)
        : null;
      const isOverdue = Boolean(
        !formattedSub &&
          assignment.submissionDeadline &&
          now > new Date(assignment.submissionDeadline)
      );

      return {
        ...assignment,
        id: assignment._id,
        deadline: assignment.submissionDeadline,
        submitted: Boolean(formattedSub),
        isOverdue,
        submissionId: formattedSub?._id || null,
        submissionStatus: formattedSub?.status || "Not Submitted",
        submittedAt: formattedSub?.submittedAt || null,
        lateSubmission: Boolean(formattedSub?.lateSubmission),
        marks: formattedSub?.marks ?? null,
        grade: formattedSub?.grade || null,
        remarks: formattedSub?.feedback || "",
        feedback: formattedSub?.feedback || "",
        evaluatedAt: formattedSub?.evaluatedAt || null,
        evaluatedByName: formattedSub?.evaluatedByName || "",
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
        message: "Active student account not found.",
      });
    }

    const assignment = await Assignment.findById(assignmentId)
      .populate("teacher", "firstName lastName teacherId")
      .lean();

    if (
      !assignment ||
      assignment.status !== "Active" ||
      !(await studentCanAccessAssignment(student, assignment))
    ) {
      return res.status(404).json({
        success: false,
        message: "Assignment not found or unavailable.",
      });
    }

    const submission = await Submission.findOne({
      assignment: assignmentId,
      student: student._id,
    }).lean();

    return res.status(200).json({
      success: true,
      assignment,
      submission: formatSubmissionForResponse(submission, assignment),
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
        message: "Active student account not found.",
      });
    }

    const assignment = await Assignment.findById(assignmentId).lean();
    if (!assignment || !(await studentCanAccessAssignment(student, assignment))) {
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
      submission: formatSubmissionForResponse(submission, assignment),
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
    const teacher = req.teacher || req.admin;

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

    if (!teacherCanManageAssignment(teacher, assignment, req.admin)) {
      return res.status(403).json({
        success: false,
        message: "Access denied.",
      });
    }

    const [eligibleStudents, submissions] = await Promise.all([
      getEligibleStudentsForAssignment(assignment),
      Submission.find({ assignment: assignment._id }).lean(),
    ]);

    return res.status(200).json({
      success: true,
      assignment: {
        ...assignment,
        stats: computeAssignmentStats(eligibleStudents, submissions),
      },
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
// SUBMIT ASSIGNMENT (WITH RESUBMISSION & DUPLICATE GUARDS)
// --------------------------------------------------

const submitAssignment = async (req, res) => {
  const uploadedKey = req.file?.filename || "";

  const cleanupNewFile = async () => {
    if (uploadedKey) {
      await safeDeleteAssignmentFile(uploadedKey);
    }
  };

  try {
    const assignmentId = req.params.assignmentId || req.params.id;
    const student = await getStudentFromRequest(req);

    if (!student) {
      await cleanupNewFile();
      return res.status(404).json({
        success: false,
        message: "Active student account not found.",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(assignmentId)) {
      await cleanupNewFile();
      return res.status(400).json({
        success: false,
        message: "Invalid assignment ID.",
      });
    }

    const assignment = await Assignment.findById(assignmentId);
    if (
      !assignment ||
      assignment.status !== "Active" ||
      !(await studentCanAccessAssignment(student, assignment))
    ) {
      await cleanupNewFile();
      return res.status(404).json({
        success: false,
        message: "Assignment not found or unavailable.",
      });
    }

    const submissionText = String(req.body?.submissionText || "").trim();
    if (!submissionText && !req.file) {
      await cleanupNewFile();
      return res.status(400).json({
        success: false,
        message: "Enter a written response or upload a file.",
      });
    }

    const now = new Date();
    const isPastDeadline =
      assignment.submissionDeadline &&
      now > new Date(assignment.submissionDeadline);

    const existingSubmission = await Submission.findOne({
      assignment: assignmentId,
      student: student._id,
    });

    if (existingSubmission) {
      if (existingSubmission.status === "Reviewed") {
        await cleanupNewFile();
        return res.status(409).json({
          success: false,
          message:
            "This assignment has already been evaluated and cannot be resubmitted.",
        });
      }

      if (!assignment.allowResubmission || isPastDeadline) {
        await cleanupNewFile();
        return res.status(409).json({
          success: false,
          message: !assignment.allowResubmission
            ? "Duplicate submission prevented: resubmission is not enabled for this assignment."
            : "Resubmission is closed because the assignment deadline has passed.",
        });
      }

      const previousKey = existingSubmission.attachmentFileKey;

      existingSubmission.submissionText = submissionText;
      if (req.file) {
        existingSubmission.attachmentFileKey = req.file.filename;
        existingSubmission.attachmentOriginalName =
          req.file.sanitizedOriginalName ||
          sanitizeOriginalFileName(req.file.originalname);
        existingSubmission.attachmentMimeType = req.file.mimetype || "";
        existingSubmission.attachmentSize = req.file.size || 0;
        existingSubmission.submittedFile = `/api/assignments/submissions/${existingSubmission._id}/file`;
      }
      existingSubmission.submittedAt = now;
      existingSubmission.lateSubmission = false;
      existingSubmission.status = "Submitted";
      existingSubmission.resubmissionCount =
        Number(existingSubmission.resubmissionCount || 0) + 1;

      await existingSubmission.save();

      if (req.file && previousKey && previousKey !== req.file.filename) {
        await safeDeleteAssignmentFile(previousKey);
      }

      notificationService
        .sendAssignmentSubmittedNotification({
          assignment,
          submission: existingSubmission,
          student,
        })
        .catch(() => {});

      return res.status(200).json({
        success: true,
        message: "Assignment resubmitted successfully.",
        submission: formatSubmissionForResponse(
          existingSubmission.toObject(),
          assignment
        ),
      });
    }

    const submissionId = new mongoose.Types.ObjectId();
    const downloadPath = req.file
      ? `/api/assignments/submissions/${submissionId}/file`
      : null;

    const submission = await Submission.create({
      _id: submissionId,
      assignment: assignment._id,
      student: student._id,
      studentId: student.studentId,
      institutionCode: assignment.institutionCode,
      submissionText,
      submittedFile: downloadPath,
      attachmentFileKey: req.file ? req.file.filename : "",
      attachmentOriginalName: req.file
        ? req.file.sanitizedOriginalName ||
          sanitizeOriginalFileName(req.file.originalname)
        : "",
      attachmentMimeType: req.file ? req.file.mimetype || "" : "",
      attachmentSize: req.file ? req.file.size || 0 : 0,
      submittedAt: now,
      status: isPastDeadline ? "Late" : "Submitted",
      lateSubmission: Boolean(isPastDeadline),
      maxMarks: assignment.maxMarks,
    });

    notificationService
      .sendAssignmentSubmittedNotification({
        assignment,
        submission,
        student,
      })
      .catch(() => {});

    return res.status(201).json({
      success: true,
      message: "Assignment submitted successfully.",
      submission: formatSubmissionForResponse(
        submission.toObject(),
        assignment
      ),
    });
  } catch (error) {
    await cleanupNewFile();
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Assignment has already been submitted.",
      });
    }
    console.error("Submit assignment error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to submit assignment.",
    });
  }
};

// --------------------------------------------------
// EVALUATE / REVIEW SUBMISSION
// --------------------------------------------------

const reviewSubmission = async (req, res) => {
  try {
    const { submissionId } = req.params;
    const body = req.body || {};
    const marks = body.marks ?? body.obtainedMarks;
    const customGrade = body.grade;
    const rawFeedback =
      body.feedback ??
      body.teacherFeedback ??
      body.remarks ??
      body.teacherRemarks ??
      "";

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

    if (!teacherCanManageAssignment(teacher, assignment, req.admin)) {
      return res.status(403).json({
        success: false,
        message:
          "Access denied. You cannot evaluate submissions for this assignment.",
      });
    }

    if (marks === undefined || marks === null || marks === "") {
      return res.status(400).json({
        success: false,
        message: "Obtained marks are required.",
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

    const teacherId = teacher._id || teacher.id;
    const evaluatorName =
      `${teacher.firstName || ""} ${teacher.lastName || ""}`.trim() ||
      teacher.name ||
      teacher.teacherId ||
      "Faculty";

    const percentage = (numericMarks / assignment.maxMarks) * 100;
    const finalGrade =
      String(customGrade || "").trim() || calculateGrade(percentage);
    const finalFeedback = String(rawFeedback || "").trim();
    const evaluatedAt = new Date();

    submission.marks = numericMarks;
    submission.maxMarks = assignment.maxMarks;
    submission.grade = finalGrade;
    submission.teacherRemarks = finalFeedback;
    submission.feedback = finalFeedback;
    submission.remarks = finalFeedback;
    submission.status = "Reviewed";
    submission.evaluatedBy = teacherId;
    submission.evaluatedByName = evaluatorName;
    submission.evaluatedAt = evaluatedAt;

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
          percentage: round2(percentage),
          grade: finalGrade,
          remarks: finalFeedback,
          examDate: submission.submittedAt || evaluatedAt,
          gradedBy: teacherId,
          gradedByName: evaluatorName,
        },
        { upsert: true, returnDocument: "after", runValidators: true }
      );

      assessAndPersistStudentRisk(
        submission.student._id,
        assignment.institutionCode
      ).catch((err) => {
        console.error("AI risk sync after evaluation warning:", err.message);
      });

      notificationService
        .sendAssignmentEvaluatedNotifications({
          assignment,
          submission,
          student: submission.student,
          teacher,
        })
        .catch((err) => {
          console.error(
            "Assignment evaluation notification warning:",
            err.message
          );
        });
    }

    return res.status(200).json({
      success: true,
      message: "Submission evaluated successfully.",
      submission: formatSubmissionForResponse(submission.toObject(), assignment),
    });
  } catch (error) {
    console.error("Review submission error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to evaluate submission.",
    });
  }
};

// --------------------------------------------------
// AUTHORIZED ATTACHMENT DOWNLOAD / PREVIEW
// --------------------------------------------------

const downloadSubmissionFile = async (req, res) => {
  try {
    const { submissionId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(submissionId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid submission ID.",
      });
    }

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

    let decoded;
    try {
      decoded = jwt.verify(authHeader.split(" ")[1], process.env.JWT_SECRET);
    } catch {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired token.",
      });
    }

    const submission = await Submission.findById(submissionId)
      .populate("assignment")
      .lean();

    if (!submission || !submission.assignment) {
      return res.status(404).json({
        success: false,
        message: "Submission not found.",
      });
    }

    const assignment = submission.assignment;
    const role = String(decoded.role || "").trim().toLowerCase();
    const userId = decoded.id || decoded._id || decoded.sub;
    let authorized = false;

    if (role === "student" && userId) {
      const student = await Student.findById(userId)
        .select("_id institutionCode status")
        .lean();
      if (
        student &&
        student.status === "Active" &&
        String(student._id) === String(submission.student) &&
        normalizeLower(student.institutionCode) ===
          normalizeLower(submission.institutionCode)
      ) {
        authorized = true;
      }
    } else if (role === "teacher" && userId) {
      const teacher = await Teacher.findById(userId)
        .select("_id institutionCode status")
        .lean();
      if (
        teacher &&
        teacher.status === "Active" &&
        teacherCanManageAssignment(teacher, assignment)
      ) {
        authorized = true;
      }
    } else if (role === "parent" && userId) {
      const parent = await Parent.findById(userId)
        .select("student institutionCode status")
        .lean();
      if (
        parent &&
        parent.status === "Active" &&
        String(parent.student) === String(submission.student) &&
        normalizeLower(parent.institutionCode) ===
          normalizeLower(submission.institutionCode)
      ) {
        authorized = true;
      }
    } else if (role === "admin" || role === "superadmin") {
      const admin = await Admin.findById(userId)
        .select("institutionCode status role")
        .lean();
      if (
        admin &&
        admin.status === "Active" &&
        (!admin.institutionCode ||
          normalizeLower(admin.institutionCode) ===
            normalizeLower(submission.institutionCode))
      ) {
        authorized = true;
      }
    }

    if (!authorized) {
      return res.status(403).json({
        success: false,
        message:
          "Access denied. You are not authorized to access this attachment.",
      });
    }

    let filePath = null;
    if (submission.attachmentFileKey) {
      filePath = resolvePrivateSubmissionPath(submission.attachmentFileKey);
    } else if (
      submission.submittedFile &&
      String(submission.submittedFile).startsWith("/uploads/")
    ) {
      filePath = resolveLegacyUploadPath(submission.submittedFile);
    }

    if (!filePath) {
      return res.status(404).json({
        success: false,
        message: "No attachment found for this submission.",
      });
    }

    try {
      const stat = await fs.promises.stat(filePath);
      if (!stat.isFile()) {
        return res.status(404).json({
          success: false,
          message: "Attachment file not found.",
        });
      }
    } catch {
      return res.status(404).json({
        success: false,
        message: "Attachment file is unavailable.",
      });
    }

    const fileName = sanitizeOriginalFileName(
      submission.attachmentOriginalName ||
        submission.attachmentFileKey ||
        `submission-${submission._id}`
    ).replace(/"/g, "");
    const disposition =
      req.query.preview === "true" &&
      isPreviewableMimeType(submission.attachmentMimeType)
        ? "inline"
        : "attachment";

    res.setHeader(
      "Content-Type",
      submission.attachmentMimeType || "application/octet-stream"
    );
    res.setHeader(
      "Content-Disposition",
      `${disposition}; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(
        fileName
      )}`
    );
    res.setHeader("Access-Control-Expose-Headers", "Content-Disposition");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");

    const stream = fs.createReadStream(filePath);
    stream.on("error", () => {
      if (!res.headersSent) {
        res.status(500).json({
          success: false,
          message: "Failed to stream attachment.",
        });
      }
    });
    return stream.pipe(res);
  } catch (error) {
    console.error("Download submission file error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve attachment.",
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
        message: "Active student account not found.",
      });
    }

    const results = await Result.find({ student: student._id })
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
  getAssignmentSubmissions,
  getAssignmentStudents,
  getSubmissionById,
  getStudentAssignments,
  getStudentAssignmentDetails,
  getStudentAssignmentSubmission,
  getAssignment,
  submitAssignment,
  reviewSubmission,
  gradeSubmission: reviewSubmission,
  downloadSubmissionFile,
  getStudentResults,
};