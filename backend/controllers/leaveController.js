
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");
const mongoose = require("mongoose");

const LeaveRequest = require("../models/LeaveRequest");
const { LEAVE_TYPES, LEAVE_STATUSES } = require("../models/LeaveRequest");
const Student = require("../models/Student");
const Parent = require("../models/Parent");
const Admin = require("../models/Admin");
const TeacherAssignment = require("../models/TeacherAssignment");
const Subject = require("../models/Subject");
const notificationService = require("../services/notificationService");

// ==========================================
// PRIVATE SUPPORTING DOCUMENT STORAGE
// ==========================================

const LEAVE_UPLOAD_DIR = path.resolve(
  __dirname,
  "../private_uploads/leave-documents"
);

const ensureLeaveUploadDir = () => {
  if (!fs.existsSync(LEAVE_UPLOAD_DIR)) {
    fs.mkdirSync(LEAVE_UPLOAD_DIR, { recursive: true });
  }
};

ensureLeaveUploadDir();

const MAX_LEAVE_DOC_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_DOC_RULES = {
  ".pdf": {
    mimes: ["application/pdf"],
    kind: "pdf",
  },
  ".jpg": {
    mimes: ["image/jpeg", "image/pjpeg"],
    kind: "jpeg",
  },
  ".jpeg": {
    mimes: ["image/jpeg", "image/pjpeg"],
    kind: "jpeg",
  },
  ".png": {
    mimes: ["image/png"],
    kind: "png",
  },
};

const sanitizeOriginalFileName = (name) =>
  path
    .basename(String(name || "document"))
    .replace(/[\x00-\x1f\x7f<>:"/\\|?*]/g, "_")
    .trim()
    .slice(0, 180);

const hasUnsafeFileChars = (name) => {
  const raw = String(name || "");
  return (
    !raw ||
    raw.includes("\0") ||
    raw.includes("..") ||
    raw.includes("/") ||
    raw.includes("\\")
  );
};

const resolveLeaveDocPath = (fileKey) => {
  if (!fileKey || typeof fileKey !== "string") {
    throw new Error("Invalid document key.");
  }
  const baseName = path.basename(fileKey.trim());
  if (!baseName || baseName !== fileKey.trim() || hasUnsafeFileChars(baseName)) {
    throw new Error("Unsafe document key rejected.");
  }
  const resolved = path.resolve(LEAVE_UPLOAD_DIR, baseName);
  if (!resolved.startsWith(`${LEAVE_UPLOAD_DIR}${path.sep}`)) {
    throw new Error("Path traversal attempt rejected.");
  }
  return resolved;
};

const safeDeleteLeaveDoc = async (fileKey) => {
  if (!fileKey) return false;
  try {
    const filePath = resolveLeaveDocPath(fileKey);
    await fs.promises.unlink(filePath);
    return true;
  } catch (err) {
    if (err.code !== "ENOENT") {
      console.error("Leave document cleanup warning:", err.message);
    }
    return false;
  }
};

const validateDocumentMagicBytes = async (file) => {
  if (!file?.path) throw new Error("Uploaded file is missing.");
  const ext = path.extname(file.originalname || "").toLowerCase();
  const rule = ALLOWED_DOC_RULES[ext];
  if (!rule) throw new Error("Unsupported supporting document format.");

  let handle;
  try {
    handle = await fs.promises.open(file.path, "r");
    const stats = await handle.stat();
    if (!stats.isFile() || stats.size <= 0) {
      throw new Error("Uploaded file is empty.");
    }

    const headerLen = Math.min(stats.size, 32);
    const header = Buffer.alloc(headerLen);
    await handle.read(header, 0, headerLen, 0);

    if (rule.kind === "pdf") {
      const idx = header.indexOf(Buffer.from("%PDF-"));
      if (idx === -1 || idx > 16) {
        throw new Error("Invalid PDF file signature.");
      }
    } else if (rule.kind === "jpeg") {
      if (
        headerLen < 3 ||
        header[0] !== 0xff ||
        header[1] !== 0xd8 ||
        header[2] !== 0xff
      ) {
        throw new Error("Invalid JPEG file signature.");
      }
    } else if (rule.kind === "png") {
      const pngSig = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      ]);
      if (headerLen < 8 || !header.subarray(0, 8).equals(pngSig)) {
        throw new Error("Invalid PNG file signature.");
      }
    }
  } finally {
    if (handle) {
      await handle.close();
    }
  }
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    ensureLeaveUploadDir();
    cb(null, LEAVE_UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const safeExt = ALLOWED_DOC_RULES[ext] ? ext : "";
    cb(null, `${Date.now()}-${crypto.randomUUID()}${safeExt}`);
  },
});

const fileFilter = (req, file, cb) => {
  const originalName = String(file.originalname || "");
  if (hasUnsafeFileChars(path.basename(originalName))) {
    return cb(new Error("Invalid supporting document filename."));
  }
  const ext = path.extname(originalName).toLowerCase();
  const rule = ALLOWED_DOC_RULES[ext];
  if (!rule) {
    return cb(
      new Error("Unsupported file type. Allowed: PDF, JPG, JPEG, PNG.")
    );
  }
  const mime = String(file.mimetype || "").toLowerCase().trim();
  if (!rule.mimes.includes(mime)) {
    return cb(
      new Error(`File MIME type (${mime || "unknown"}) does not match ${ext}.`)
    );
  }
  return cb(null, true);
};

const leaveMulter = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_LEAVE_DOC_BYTES,
    files: 1,
  },
});

const leaveDocumentUploadMiddleware = (req, res, next) => {
  const uploadSingle = leaveMulter.single("supportingDocument");
  uploadSingle(req, res, async (err) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({
          success: false,
          message: "Supporting document must not exceed 5 MB.",
        });
      }
      return res.status(400).json({
        success: false,
        message: err.message || "Supporting document upload failed.",
      });
    }

    if (!req.file) {
      return next();
    }

    try {
      await validateDocumentMagicBytes(req.file);
      req.file.sanitizedOriginalName = sanitizeOriginalFileName(
        req.file.originalname
      );
      return next();
    } catch (validationError) {
      await safeDeleteLeaveDoc(req.file.filename);
      return res.status(400).json({
        success: false,
        message:
          validationError.message ||
          "Uploaded file failed security validation.",
      });
    }
  });
};

// ==========================================
// HELPERS
// ==========================================

const escapeRegex = (value) =>
  String(value ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const exactRegex = (value) =>
  new RegExp(`^${escapeRegex(String(value ?? "").trim())}$`, "i");

const normalizeLower = (value) =>
  String(value ?? "").trim().toLowerCase();

const isValidIsoDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) {
    return false;
  }
  const d = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
};

const parseDateKey = (value) => {
  const raw = String(value || "").trim().slice(0, 10);
  return isValidIsoDate(raw) ? raw : "";
};

const calculateTotalLeaveDays = (startKey, endKey) => {
  const startMs = Date.parse(`${startKey}T00:00:00.000Z`);
  const endMs = Date.parse(`${endKey}T00:00:00.000Z`);
  return Math.floor((endMs - startMs) / (24 * 60 * 60 * 1000)) + 1;
};

const buildSummaryCounts = (leaves) => {
  const summary = {
    total: leaves.length,
    pending: 0,
    approved: 0,
    rejected: 0,
    cancelled: 0,
  };
  for (const item of leaves) {
    if (item.status === "Pending") summary.pending += 1;
    else if (item.status === "Approved") summary.approved += 1;
    else if (item.status === "Rejected") summary.rejected += 1;
    else if (item.status === "Cancelled") summary.cancelled += 1;
  }
  return summary;
};

const getEligibleStudentIdsForTeacher = async (teacher) => {
  if (!teacher?._id || !teacher.institutionCode) {
    return [];
  }

  const instRegex = exactRegex(teacher.institutionCode);

  const assignments = await TeacherAssignment.find({
    teacher: teacher._id,
    institutionCode: instRegex,
    status: "Active",
  }).lean();

  if (!assignments.length) {
    return [];
  }

  const studentConditions = [];

  for (const assignment of assignments) {
    const subjects = await Subject.find({
      institutionCode: instRegex,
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
    const isElective = matchingSubjects.some(
      (s) => s.subjectType === "Elective"
    );

    const base = {
      course: exactRegex(assignment.course),
      academicYear: exactRegex(assignment.academicYear),
      semester: exactRegex(assignment.semester),
      section: exactRegex(assignment.section),
    };

    if (isElective && subjectIds.length > 0) {
      studentConditions.push({
        ...base,
        selectedSubjects: { $in: subjectIds },
      });
    } else if (subjectIds.length > 0 && assignment.department) {
      studentConditions.push({
        ...base,
        $or: [
          { selectedSubjects: { $in: subjectIds } },
          { department: exactRegex(assignment.department) },
        ],
      });
    } else if (subjectIds.length > 0) {
      studentConditions.push({
        ...base,
        selectedSubjects: { $in: subjectIds },
      });
    } else if (assignment.department) {
      studentConditions.push({
        ...base,
        department: exactRegex(assignment.department),
      });
    } else {
      studentConditions.push(base);
    }
  }

  if (!studentConditions.length) {
    return [];
  }

  const students = await Student.find({
    institutionCode: instRegex,
    status: "Active",
    $or: studentConditions,
  })
    .select("_id")
    .lean();

  return students.map((s) => s._id);
};

const resolveAuthorizedAdminScope = async (req) => {
  const adminId = req.admin?.id || req.user?.id;
  if (!adminId || !mongoose.Types.ObjectId.isValid(adminId)) {
    return null;
  }

  const admin = await Admin.findById(adminId)
    .select("name email role institutionCode status")
    .lean();

  if (!admin || admin.status !== "Active") {
    return null;
  }

  return {
    admin,
    scopedInstitution: String(admin.institutionCode || "")
      .trim()
      .toUpperCase(),
  };
};

const createLeaveApplicationForStudent = async ({
  student,
  appliedByRole,
  appliedByParent = null,
  appliedByName,
  actorId,
  actorModel,
  body,
  file,
}) => {
  const leaveType = String(body?.leaveType || "").trim();
  const startDateKey = parseDateKey(body?.startDate);
  const endDateKey = parseDateKey(body?.endDate);
  const reason = String(body?.reason || "").trim();

  if (!LEAVE_TYPES.includes(leaveType)) {
    return {
      ok: false,
      status: 400,
      message: "Leave type must be Medical, Personal, Family Emergency, or Other.",
    };
  }

  if (!startDateKey || !endDateKey) {
    return {
      ok: false,
      status: 400,
      message: "Valid startDate and endDate (YYYY-MM-DD) are required.",
    };
  }

  if (endDateKey < startDateKey) {
    return {
      ok: false,
      status: 400,
      message: "End date must be on or after start date.",
    };
  }

  const totalDays = calculateTotalLeaveDays(startDateKey, endDateKey);
  if (totalDays > 90) {
    return {
      ok: false,
      status: 400,
      message: "Single leave application cannot exceed 90 days.",
    };
  }

  if (reason.length < 5 || reason.length > 1000) {
    return {
      ok: false,
      status: 400,
      message: "Leave reason must be between 5 and 1000 characters.",
    };
  }

  // Prevent duplicate or overlapping Pending / Approved leave requests
  const overlapping = await LeaveRequest.findOne({
    student: student._id,
    institutionCode: String(student.institutionCode || "").trim().toUpperCase(),
    status: { $in: ["Pending", "Approved"] },
    startDateKey: { $lte: endDateKey },
    endDateKey: { $gte: startDateKey },
  })
    .select("leaveId startDateKey endDateKey status")
    .lean();

  if (overlapping) {
    return {
      ok: false,
      status: 409,
      message: `An active (${overlapping.status}) leave request (${overlapping.leaveId}) already overlaps with ${overlapping.startDateKey} to ${overlapping.endDateKey}.`,
    };
  }

  const startDate = new Date(`${startDateKey}T00:00:00.000+05:30`);
  const endDate = new Date(`${endDateKey}T23:59:59.999+05:30`);
  const studentName = `${student.firstName || ""} ${student.lastName || ""}`.trim();

  const leave = await LeaveRequest.create({
    student: student._id,
    studentId: student.studentId,
    studentName,
    institutionCode: String(student.institutionCode || "").trim().toUpperCase(),
    course: student.course,
    department: student.department,
    academicYear: student.academicYear,
    semester: student.semester,
    section: student.section,
    appliedByRole,
    appliedByParent: appliedByParent?._id || null,
    appliedByName,
    leaveType,
    startDate,
    endDate,
    startDateKey,
    endDateKey,
    totalDays,
    reason,
    supportingDocument: file
      ? {
          fileKey: file.filename,
          originalFileName:
            file.sanitizedOriginalName ||
            sanitizeOriginalFileName(file.originalname),
          mimeType: file.mimetype || "",
          fileSize: file.size || 0,
        }
      : {},
    status: "Pending",
    auditTrail: [
      {
        action: "Submitted",
        actorId,
        actorModel,
        actorRole: appliedByRole,
        actorName: appliedByName,
        previousStatus: "",
        newStatus: "Pending",
        remarks: reason.slice(0, 250),
        timestamp: new Date(),
      },
    ],
  });

  // Notify eligible assigned teachers (never fails leave submission)
  const notificationSummary =
    await notificationService.sendLeaveSubmittedNotifications({
      leave,
      student,
      appliedByRole,
      parent: appliedByParent,
    });

  return {
    ok: true,
    status: 201,
    leave,
    notificationSummary,
  };
};

// ==========================================
// STUDENT ENDPOINTS
// ==========================================

// POST /api/leaves/student
const applyStudentLeave = async (req, res) => {
  const uploadedKey = req.file?.filename || "";
  try {
    const student = await Student.findById(req.user?.id).lean();
    if (!student || student.status !== "Active") {
      await safeDeleteLeaveDoc(uploadedKey);
      return res.status(403).json({
        success: false,
        message: "Active student account required.",
      });
    }

    const studentName = `${student.firstName || ""} ${student.lastName || ""}`.trim();
    const outcome = await createLeaveApplicationForStudent({
      student,
      appliedByRole: "student",
      appliedByParent: null,
      appliedByName: studentName,
      actorId: student._id,
      actorModel: "Student",
      body: req.body,
      file: req.file,
    });

    if (!outcome.ok) {
      await safeDeleteLeaveDoc(uploadedKey);
      return res.status(outcome.status).json({
        success: false,
        message: outcome.message,
      });
    }

    return res.status(201).json({
      success: true,
      message: "Leave application submitted successfully.",
      leave: outcome.leave,
      notifications: outcome.notificationSummary,
    });
  } catch (error) {
    await safeDeleteLeaveDoc(uploadedKey);
    console.error("Apply student leave error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to submit leave application.",
    });
  }
};

// GET /api/leaves/student
const getStudentLeaves = async (req, res) => {
  try {
    const student = await Student.findById(req.user?.id).lean();
    if (!student || student.status !== "Active") {
      return res.status(403).json({
        success: false,
        message: "Active student account required.",
      });
    }

    const baseFilter = {
      student: student._id,
      institutionCode: exactRegex(student.institutionCode),
    };

    const queryFilter = { ...baseFilter };
    const { status } = req.query;
    if (status && status !== "all" && LEAVE_STATUSES.includes(status)) {
      queryFilter.status = status;
    }

    const [leaves, allForSummary] = await Promise.all([
      LeaveRequest.find(queryFilter).sort({ createdAt: -1 }).lean(),
      LeaveRequest.find(baseFilter).select("status").lean(),
    ]);

    return res.status(200).json({
      success: true,
      count: leaves.length,
      summary: buildSummaryCounts(allForSummary),
      leaves,
    });
  } catch (error) {
    console.error("Get student leaves error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load leave applications.",
    });
  }
};

// PATCH /api/leaves/student/:id/cancel
const cancelStudentLeave = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid leave request ID.",
      });
    }

    const student = await Student.findById(req.user?.id).lean();
    if (!student || student.status !== "Active") {
      return res.status(403).json({
        success: false,
        message: "Active student account required.",
      });
    }

    const existing = await LeaveRequest.findOne({
      _id: id,
      student: student._id,
      institutionCode: exactRegex(student.institutionCode),
    }).lean();

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Leave request not found.",
      });
    }

    if (existing.status !== "Pending") {
      return res.status(409).json({
        success: false,
        message: `Only Pending leave requests can be cancelled. Current status: ${existing.status}.`,
      });
    }

    const studentName = `${student.firstName || ""} ${student.lastName || ""}`.trim();
    const updated = await LeaveRequest.findOneAndUpdate(
      {
        _id: id,
        student: student._id,
        status: "Pending",
      },
      {
        $set: {
          status: "Cancelled",
          cancelledByRole: "student",
          cancelledAt: new Date(),
        },
        $push: {
          auditTrail: {
            action: "Cancelled",
            actorId: student._id,
            actorModel: "Student",
            actorRole: "student",
            actorName: studentName,
            previousStatus: "Pending",
            newStatus: "Cancelled",
            remarks: "Cancelled by student.",
            timestamp: new Date(),
          },
        },
      },
      { returnDocument: "after" }
    ).lean();

    if (!updated) {
      return res.status(409).json({
        success: false,
        message: "Leave status changed concurrently. Please refresh.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Leave request cancelled successfully.",
      leave: updated,
    });
  } catch (error) {
    console.error("Cancel student leave error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to cancel leave request.",
    });
  }
};

// ==========================================
// PARENT ENDPOINTS
// ==========================================

const resolveVerifiedParentAndChild = async (parentId) => {
  const parent = await Parent.findById(parentId).lean();
  if (!parent || parent.status !== "Active" || !parent.student) {
    return { ok: false, status: 403, message: "Active linked parent account required." };
  }

  const student = await Student.findOne({
    _id: parent.student,
    institutionCode: exactRegex(parent.institutionCode),
    status: "Active",
  }).lean();

  if (!student) {
    return {
      ok: false,
      status: 404,
      message: "Verified linked active student record not found.",
    };
  }

  return { ok: true, parent, student };
};

// GET /api/leaves/parent
const getParentLeaves = async (req, res) => {
  try {
    const resolved = await resolveVerifiedParentAndChild(req.parentId);
    if (!resolved.ok) {
      return res.status(resolved.status).json({
        success: false,
        message: resolved.message,
      });
    }

    const { student } = resolved;
    const baseFilter = {
      student: student._id,
      institutionCode: exactRegex(student.institutionCode),
    };

    const queryFilter = { ...baseFilter };
    const { status } = req.query;
    if (status && status !== "all" && LEAVE_STATUSES.includes(status)) {
      queryFilter.status = status;
    }

    const [leaves, allForSummary] = await Promise.all([
      LeaveRequest.find(queryFilter).sort({ createdAt: -1 }).lean(),
      LeaveRequest.find(baseFilter).select("status").lean(),
    ]);

    return res.status(200).json({
      success: true,
      count: leaves.length,
      summary: buildSummaryCounts(allForSummary),
      student: {
        id: student._id,
        studentId: student.studentId,
        firstName: student.firstName,
        lastName: student.lastName,
        course: student.course,
        department: student.department,
        academicYear: student.academicYear,
        semester: student.semester,
        section: student.section,
      },
      leaves,
    });
  } catch (error) {
    console.error("Get parent leaves error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load child's leave applications.",
    });
  }
};

// POST /api/leaves/parent
const applyParentLeave = async (req, res) => {
  const uploadedKey = req.file?.filename || "";
  try {
    const resolved = await resolveVerifiedParentAndChild(req.parentId);
    if (!resolved.ok) {
      await safeDeleteLeaveDoc(uploadedKey);
      return res.status(resolved.status).json({
        success: false,
        message: resolved.message,
      });
    }

    const { parent, student } = resolved;
    const parentName = `${parent.firstName || ""} ${parent.lastName || ""}`.trim();

    const outcome = await createLeaveApplicationForStudent({
      student,
      appliedByRole: "parent",
      appliedByParent: parent,
      appliedByName: parentName,
      actorId: parent._id,
      actorModel: "Parent",
      body: req.body,
      file: req.file,
    });

    if (!outcome.ok) {
      await safeDeleteLeaveDoc(uploadedKey);
      return res.status(outcome.status).json({
        success: false,
        message: outcome.message,
      });
    }

    return res.status(201).json({
      success: true,
      message: "Leave application submitted on behalf of student.",
      leave: outcome.leave,
      notifications: outcome.notificationSummary,
    });
  } catch (error) {
    await safeDeleteLeaveDoc(uploadedKey);
    console.error("Apply parent leave error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to submit leave application.",
    });
  }
};

// PATCH /api/leaves/parent/:id/cancel
const cancelParentLeave = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid leave request ID.",
      });
    }

    const resolved = await resolveVerifiedParentAndChild(req.parentId);
    if (!resolved.ok) {
      return res.status(resolved.status).json({
        success: false,
        message: resolved.message,
      });
    }

    const { parent, student } = resolved;
    const existing = await LeaveRequest.findOne({
      _id: id,
      student: student._id,
      institutionCode: exactRegex(student.institutionCode),
    }).lean();

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Leave request not found for linked child.",
      });
    }

    if (existing.status !== "Pending") {
      return res.status(409).json({
        success: false,
        message: `Only Pending leave requests can be cancelled. Current status: ${existing.status}.`,
      });
    }

    const parentName = `${parent.firstName || ""} ${parent.lastName || ""}`.trim();
    const updated = await LeaveRequest.findOneAndUpdate(
      {
        _id: id,
        student: student._id,
        status: "Pending",
      },
      {
        $set: {
          status: "Cancelled",
          cancelledByRole: "parent",
          cancelledAt: new Date(),
        },
        $push: {
          auditTrail: {
            action: "Cancelled",
            actorId: parent._id,
            actorModel: "Parent",
            actorRole: "parent",
            actorName: parentName,
            previousStatus: "Pending",
            newStatus: "Cancelled",
            remarks: "Cancelled by parent.",
            timestamp: new Date(),
          },
        },
      },
      { returnDocument: "after" }
    ).lean();

    if (!updated) {
      return res.status(409).json({
        success: false,
        message: "Leave status changed concurrently. Please refresh.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Leave request cancelled successfully.",
      leave: updated,
    });
  } catch (error) {
    console.error("Cancel parent leave error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to cancel leave request.",
    });
  }
};

// ==========================================
// TEACHER ENDPOINTS
// ==========================================

// GET /api/leaves/teacher
const getTeacherLeaveRequests = async (req, res) => {
  try {
    const teacher = req.teacher;
    const eligibleStudentIds = await getEligibleStudentIdsForTeacher(teacher);

    if (!eligibleStudentIds.length) {
      return res.status(200).json({
        success: true,
        count: 0,
        summary: {
          total: 0,
          pending: 0,
          approved: 0,
          rejected: 0,
          cancelled: 0,
        },
        leaves: [],
      });
    }

    const baseFilter = {
      student: { $in: eligibleStudentIds },
      institutionCode: exactRegex(teacher.institutionCode),
    };

    const queryFilter = { ...baseFilter };
    const { status, search = "", leaveType } = req.query;

    if (status && status !== "all" && LEAVE_STATUSES.includes(status)) {
      queryFilter.status = status;
    }

    if (leaveType && leaveType !== "all" && LEAVE_TYPES.includes(leaveType)) {
      queryFilter.leaveType = leaveType;
    }

    const trimmedSearch = String(search || "").trim();
    if (trimmedSearch) {
      const rx = new RegExp(escapeRegex(trimmedSearch), "i");
      queryFilter.$or = [
        { studentName: rx },
        { studentId: rx },
        { leaveId: rx },
        { course: rx },
        { section: rx },
      ];
    }

    const [leaves, allForSummary] = await Promise.all([
      LeaveRequest.find(queryFilter).sort({ createdAt: -1 }).lean(),
      LeaveRequest.find(baseFilter).select("status").lean(),
    ]);

    return res.status(200).json({
      success: true,
      count: leaves.length,
      summary: buildSummaryCounts(allForSummary),
      leaves,
    });
  } catch (error) {
    console.error("Get teacher leave requests error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load student leave requests.",
    });
  }
};

// PATCH /api/leaves/teacher/:id/review
const reviewLeaveRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, teacherRemarks = "" } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid leave request ID.",
      });
    }

    if (!["Approved", "Rejected"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Review status must be Approved or Rejected.",
      });
    }

    const cleanRemarks = String(teacherRemarks || "").trim();
    if (status === "Rejected" && !cleanRemarks) {
      return res.status(400).json({
        success: false,
        message: "Rejection remarks are mandatory when rejecting a leave request.",
      });
    }
    if (cleanRemarks.length > 500) {
      return res.status(400).json({
        success: false,
        message: "Teacher remarks cannot exceed 500 characters.",
      });
    }

    const teacher = req.teacher;
    const leave = await LeaveRequest.findById(id).lean();
    if (!leave) {
      return res.status(404).json({
        success: false,
        message: "Leave request not found.",
      });
    }

    if (
      normalizeLower(leave.institutionCode) !==
      normalizeLower(teacher.institutionCode)
    ) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to review requests outside your institution.",
      });
    }

    const eligibleStudentIds = await getEligibleStudentIdsForTeacher(teacher);
    const eligibleSet = new Set(eligibleStudentIds.map((sid) => String(sid)));

    if (!eligibleSet.has(String(leave.student))) {
      return res.status(403).json({
        success: false,
        message: "You can only review leave requests for students assigned to you.",
      });
    }

    if (leave.status !== "Pending") {
      return res.status(409).json({
        success: false,
        message: `Leave request has already been ${leave.status} and cannot be reviewed again.`,
      });
    }

    const teacherName = `${teacher.firstName || ""} ${teacher.lastName || ""}`.trim();
    const reviewedAt = new Date();

    const updated = await LeaveRequest.findOneAndUpdate(
      {
        _id: id,
        status: "Pending",
        institutionCode: exactRegex(teacher.institutionCode),
      },
      {
        $set: {
          status,
          reviewedBy: teacher._id,
          reviewedByTeacherId: teacher.teacherId || "",
          reviewedByName: teacherName,
          reviewedAt,
          teacherRemarks: cleanRemarks,
        },
        $push: {
          auditTrail: {
            action: status,
            actorId: teacher._id,
            actorModel: "Teacher",
            actorRole: "teacher",
            actorName: teacherName,
            previousStatus: "Pending",
            newStatus: status,
            remarks: cleanRemarks || `${status} by ${teacherName}`,
            timestamp: reviewedAt,
          },
        },
      },
      { returnDocument: "after" }
    ).lean();

    if (!updated) {
      return res.status(409).json({
        success: false,
        message: "Leave request was already processed by another action.",
      });
    }

    const student = await Student.findById(updated.student)
      .select("_id studentId firstName lastName institutionCode")
      .lean();

    let notificationSummary = null;
    if (student) {
      notificationSummary =
        await notificationService.sendLeaveDecisionNotifications({
          leave: updated,
          student,
          teacher,
        });
    }

    return res.status(200).json({
      success: true,
      message: `Leave request ${status.toLowerCase()} successfully.`,
      leave: updated,
      notifications: notificationSummary,
    });
  } catch (error) {
    console.error("Review leave request error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to review leave request.",
    });
  }
};

// ==========================================
// ADMIN ENDPOINTS
// ==========================================

const buildAdminLeaveFilters = (reqQuery, scopedInstitution) => {
  const {
    institutionCode,
    course,
    department,
    academicYear,
    semester,
    section,
    status,
    leaveType,
    search,
    startDate,
    endDate,
  } = reqQuery || {};

  const baseScopeFilter = {};
  if (scopedInstitution) {
    baseScopeFilter.institutionCode = exactRegex(scopedInstitution);
  } else if (institutionCode && institutionCode !== "all" && String(institutionCode).trim()) {
    baseScopeFilter.institutionCode = exactRegex(institutionCode);
  }

  const queryFilter = { ...baseScopeFilter };

  if (course && course !== "all" && String(course).trim()) {
    queryFilter.course = exactRegex(course);
  }
  if (department && department !== "all" && String(department).trim()) {
    queryFilter.department = exactRegex(department);
  }
  if (academicYear && academicYear !== "all" && String(academicYear).trim()) {
    queryFilter.academicYear = exactRegex(academicYear);
  }
  if (semester && semester !== "all" && String(semester).trim()) {
    queryFilter.semester = exactRegex(semester);
  }
  if (section && section !== "all" && String(section).trim()) {
    queryFilter.section = exactRegex(section);
  }
  if (status && status !== "all" && LEAVE_STATUSES.includes(status)) {
    queryFilter.status = status;
  }
  if (leaveType && leaveType !== "all" && LEAVE_TYPES.includes(leaveType)) {
    queryFilter.leaveType = leaveType;
  }

  const startKey = parseDateKey(startDate);
  const endKey = parseDateKey(endDate);
  if (startKey) {
    queryFilter.endDateKey = { ...(queryFilter.endDateKey || {}), $gte: startKey };
  }
  if (endKey) {
    queryFilter.startDateKey = { ...(queryFilter.startDateKey || {}), $lte: endKey };
  }

  const trimmedSearch = String(search || "").trim();
  if (trimmedSearch) {
    const rx = new RegExp(escapeRegex(trimmedSearch), "i");
    queryFilter.$or = [
      { studentName: rx },
      { studentId: rx },
      { leaveId: rx },
    ];
  }

  return { baseScopeFilter, queryFilter };
};

// GET /api/leaves/admin
const getAdminLeaves = async (req, res) => {
  try {
    const scope = await resolveAuthorizedAdminScope(req);
    if (!scope) {
      return res.status(403).json({
        success: false,
        message: "Active admin authorization required.",
      });
    }

    const { baseScopeFilter, queryFilter } = buildAdminLeaveFilters(
      req.query,
      scope.scopedInstitution
    );

    const [leaves, allScopedForSummary] = await Promise.all([
      LeaveRequest.find(queryFilter).sort({ createdAt: -1 }).limit(500).lean(),
      LeaveRequest.find(baseScopeFilter).select("status").lean(),
    ]);

    return res.status(200).json({
      success: true,
      authorizedInstitution: scope.scopedInstitution || "ALL",
      count: leaves.length,
      summary: buildSummaryCounts(allScopedForSummary),
      leaves,
    });
  } catch (error) {
    console.error("Get admin leaves error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load leave applications.",
    });
  }
};

const csvEscape = (value) => {
  const str = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
};

// GET /api/leaves/admin/export
const exportAdminLeavesCsv = async (req, res) => {
  try {
    const scope = await resolveAuthorizedAdminScope(req);
    if (!scope) {
      return res.status(403).json({
        success: false,
        message: "Active admin authorization required.",
      });
    }

    const { queryFilter } = buildAdminLeaveFilters(
      req.query,
      scope.scopedInstitution
    );

    const leaves = await LeaveRequest.find(queryFilter)
      .sort({ createdAt: -1 })
      .limit(2000)
      .lean();

    const headers = [
      "Leave ID",
      "Student ID",
      "Student Name",
      "Institution",
      "Course",
      "Department",
      "Academic Year",
      "Semester",
      "Section",
      "Leave Type",
      "Start Date",
      "End Date",
      "Total Days",
      "Applied By",
      "Status",
      "Reviewed By",
      "Reviewed At (IST)",
      "Teacher Remarks",
      "Reason",
      "Created At (IST)",
    ];

    const rows = leaves.map((item) => [
      item.leaveId,
      item.studentId,
      item.studentName,
      item.institutionCode,
      item.course,
      item.department,
      item.academicYear,
      item.semester,
      item.section,
      item.leaveType,
      item.startDateKey,
      item.endDateKey,
      item.totalDays,
      `${item.appliedByRole}${item.appliedByName ? ` (${item.appliedByName})` : ""}`,
      item.status,
      item.reviewedByName || "",
      item.reviewedAt
        ? new Date(item.reviewedAt).toLocaleString("en-IN", {
            timeZone: "Asia/Kolkata",
          })
        : "",
      item.teacherRemarks || "",
      item.reason || "",
      item.createdAt
        ? new Date(item.createdAt).toLocaleString("en-IN", {
            timeZone: "Asia/Kolkata",
          })
        : "",
    ]);

    const csvContent = [
      headers.map(csvEscape).join(","),
      ...rows.map((row) => row.map(csvEscape).join(",")),
    ].join("\r\n");

    const fileDate = new Date()
      .toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
      .replace(/-/g, "");

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="leave-report-${fileDate}.csv"`
    );

    return res.status(200).send(csvContent);
  } catch (error) {
    console.error("Export admin leaves CSV error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to export leave report.",
    });
  }
};

// ==========================================
// PROTECTED SUPPORTING DOCUMENT ACCESS
// ==========================================

// GET /api/leaves/:id/document
const streamSupportingDocument = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid leave request ID.",
      });
    }

    const leave = await LeaveRequest.findById(id).lean();
    if (!leave) {
      return res.status(404).json({
        success: false,
        message: "Leave request not found.",
      });
    }

    if (!leave.supportingDocument?.fileKey) {
      return res.status(404).json({
        success: false,
        message: "No supporting document attached to this leave request.",
      });
    }

    // Authorize caller against existing role middlewares / JWT
    const jwt = require("jsonwebtoken");
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authentication token is required.",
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

    let authorized = false;

    if (decoded.role === "student" && decoded.id) {
      const student = await Student.findById(decoded.id).select("_id status").lean();
      if (
        student &&
        student.status === "Active" &&
        String(student._id) === String(leave.student)
      ) {
        authorized = true;
      }
    } else if (decoded.role === "parent" && decoded.id) {
      const parent = await Parent.findById(decoded.id)
        .select("student institutionCode status")
        .lean();
      if (
        parent &&
        parent.status === "Active" &&
        String(parent.student) === String(leave.student) &&
        normalizeLower(parent.institutionCode) === normalizeLower(leave.institutionCode)
      ) {
        authorized = true;
      }
    } else if (decoded.role === "teacher" && decoded.id) {
      const Teacher = require("../models/Teacher");
      const teacher = await Teacher.findById(decoded.id).select("-password").lean();
      if (
        teacher &&
        teacher.status === "Active" &&
        normalizeLower(teacher.institutionCode) === normalizeLower(leave.institutionCode)
      ) {
        const eligibleIds = await getEligibleStudentIdsForTeacher(teacher);
        if (eligibleIds.some((sid) => String(sid) === String(leave.student))) {
          authorized = true;
        }
      }
    } else if (decoded.role === "admin" && decoded.id) {
      const admin = await Admin.findById(decoded.id)
        .select("institutionCode status")
        .lean();
      if (
        admin &&
        admin.status === "Active" &&
        (!admin.institutionCode ||
          normalizeLower(admin.institutionCode) === normalizeLower(leave.institutionCode))
      ) {
        authorized = true;
      }
    }

    if (!authorized) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to access this supporting document.",
      });
    }

    let filePath;
    try {
      filePath = resolveLeaveDocPath(leave.supportingDocument.fileKey);
      const stat = await fs.promises.stat(filePath);
      if (!stat.isFile()) {
        return res.status(404).json({
          success: false,
          message: "Supporting document file not found.",
        });
      }
    } catch {
      return res.status(404).json({
        success: false,
        message: "Supporting document file is unavailable.",
      });
    }

    const disposition =
      req.query.download === "true" ? "attachment" : "inline";
    const safeName = sanitizeOriginalFileName(
      leave.supportingDocument.originalFileName || leave.supportingDocument.fileKey
    ).replace(/"/g, "");

    res.setHeader(
      "Content-Type",
      leave.supportingDocument.mimeType || "application/octet-stream"
    );
    res.setHeader(
      "Content-Disposition",
      `${disposition}; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(safeName)}`
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");

    const stream = fs.createReadStream(filePath);
    stream.on("error", () => {
      if (!res.headersSent) {
        res.status(500).json({
          success: false,
          message: "Failed to stream supporting document.",
        });
      }
    });

    return stream.pipe(res);
  } catch (error) {
    console.error("Stream supporting document error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to access supporting document.",
    });
  }
};

module.exports = {
  leaveDocumentUploadMiddleware,
  applyStudentLeave,
  getStudentLeaves,
  cancelStudentLeave,
  getParentLeaves,
  applyParentLeave,
  cancelParentLeave,
  getTeacherLeaveRequests,
  reviewLeaveRequest,
  getAdminLeaves,
  exportAdminLeavesCsv,
  streamSupportingDocument,
};