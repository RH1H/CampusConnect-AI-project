const fs = require("fs");
const mongoose = require("mongoose");

const StudyMaterial = require("../models/StudyMaterial");
const {
  MATERIAL_TYPES,
  isValidHttpUrl,
} = require("../models/StudyMaterial");
const StudyMaterialBookmark = require("../models/StudyMaterialBookmark");
const TeacherAssignment = require("../models/TeacherAssignment");
const Subject = require("../models/Subject");
const Student = require("../models/Student");
const notificationService = require("../services/notificationService");
const {
  isPreviewableMimeType,
  resolvePrivateFilePath,
  safeDeleteFile,
  sanitizeOriginalFileName,
} = require("../middleware/studyMaterialUpload");

const escapeRegex = (value) =>
  String(value ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const exactRegex = (value) =>
  new RegExp(`^${escapeRegex(String(value ?? "").trim())}$`, "i");

const normalizeCompare = (value) =>
  String(value ?? "")
    .trim()
    .toLowerCase();

const buildContentDisposition = (dispositionType, originalFileName) => {
  const safeName = sanitizeOriginalFileName(
    originalFileName || "study-material"
  ).replace(/"/g, "");
  return `${dispositionType}; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(
    safeName
  )}`;
};

/**
 * Resolve the single unambiguous active Subject ObjectId for a TeacherAssignment.
 * Rejects missing or ambiguous mappings rather than granting broad name-based access.
 */
const resolveSubjectForTeacherAssignment = async (teacherAssignment) => {
  const institutionCode = String(teacherAssignment.institutionCode || "")
    .trim()
    .toUpperCase();

  const candidates = await Subject.find({
    institutionCode: exactRegex(institutionCode),
    course: exactRegex(teacherAssignment.course),
    academicYear: exactRegex(teacherAssignment.academicYear),
    semester: exactRegex(teacherAssignment.semester),
    status: "Active",
  }).lean();

  const nameMatches = candidates.filter(
    (subj) =>
      normalizeCompare(subj.name) ===
      normalizeCompare(teacherAssignment.subject)
  );

  if (nameMatches.length === 0) {
    return {
      ok: false,
      status: 400,
      message:
        "No active Subject record matches this teacher assignment's institution, course, academic year, semester, and subject.",
    };
  }

  if (nameMatches.length === 1) {
    return { ok: true, subject: nameMatches[0] };
  }

  // Disambiguate multiple active subjects sharing the same name by department
  const departmentMatches = nameMatches.filter(
    (subj) =>
      normalizeCompare(subj.department) ===
      normalizeCompare(teacherAssignment.department)
  );

  if (departmentMatches.length === 1) {
    return { ok: true, subject: departmentMatches[0] };
  }

  return {
    ok: false,
    status: 409,
    message:
      "Ambiguous subject mapping detected for this assignment. Multiple active Subject records match; please resolve duplicate subject definitions in Admin Subjects before uploading.",
  };
};

/**
 * Load active Student document from authenticated JWT payload.
 */
const getActiveStudentFromRequest = async (req) => {
  const identity = req.user?._id || req.user?.id || req.user?.sub;
  let student = null;

  if (identity && mongoose.Types.ObjectId.isValid(identity)) {
    student = await Student.findById(identity).populate(
      "selectedSubjects",
      "name code subjectType institutionCode course department academicYear semester status"
    );
  }

  if (!student && req.user?.studentId) {
    student = await Student.findOne({
      studentId: req.user.studentId,
    }).populate(
      "selectedSubjects",
      "name code subjectType institutionCode course department academicYear semester status"
    );
  }

  if (!student || student.status !== "Active") {
    return null;
  }

  return student;
};

const studentAcademicProfileComplete = (student) => {
  const required = [
    "institutionCode",
    "course",
    "academicYear",
    "semester",
    "section",
  ];
  return required.every(
    (field) =>
      student[field] !== undefined &&
      student[field] !== null &&
      String(student[field]).trim() !== ""
  );
};

/**
 * Verify student eligibility strictly on:
 * institutionCode, course, academicYear, semester, section, and enrolled Subject ObjectId.
 * Intentionally excludes department matching to preserve cross-department enrollment.
 */
const verifyStudentEligibilityForMaterial = (student, material) => {
  if (!student || !material || material.status !== "Active") {
    return false;
  }

  const matchingFields = [
    "institutionCode",
    "course",
    "academicYear",
    "semester",
    "section",
  ];

  const academicMatch = matchingFields.every((field) => {
    const sVal = normalizeCompare(student[field]);
    const mVal = normalizeCompare(material[field]);
    return sVal !== "" && sVal === mVal;
  });

  if (!academicMatch) {
    return false;
  }

  const materialSubjectId = String(
    material.subject?._id || material.subject || ""
  );
  if (!materialSubjectId) {
    return false;
  }

  const enrolledIds = new Set(
    (student.selectedSubjects || [])
      .filter((subj) => !subj?.status || subj.status === "Active")
      .map((subj) => String(subj._id || subj))
  );

  return enrolledIds.has(materialSubjectId);
};

const streamPrivateMaterialFile = async (
  res,
  material,
  dispositionType = "attachment"
) => {
  if (!material.fileUrl) {
    return res.status(404).json({
      success: false,
      message: "No uploaded file is attached to this study material.",
    });
  }

  let filePath;
  try {
    filePath = resolvePrivateFilePath(material.fileUrl);
    const stat = await fs.promises.stat(filePath);
    if (!stat.isFile()) {
      return res.status(404).json({
        success: false,
        message: "Study material file not found.",
      });
    }
  } catch {
    return res.status(404).json({
      success: false,
      message: "Study material file is unavailable.",
    });
  }

  res.setHeader(
    "Content-Type",
    material.mimeType || "application/octet-stream"
  );
  res.setHeader(
    "Content-Disposition",
    buildContentDisposition(
      dispositionType,
      material.originalFileName || material.fileUrl
    )
  );
  res.setHeader("Access-Control-Expose-Headers", "Content-Disposition");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "private, no-store");

  const stream = fs.createReadStream(filePath);
  stream.on("error", (streamErr) => {
    console.error("Study material file stream error:", streamErr.message);
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        message: "Failed to stream study material file.",
      });
    }
  });

  return stream.pipe(res);
};

// ==================================================
// TEACHER CONTROLLERS
// ==================================================

/**
 * GET /api/study-materials/teacher/assigned-classes
 * Return logged-in teacher's active assigned classes and resolved Subject records.
 */
const getTeacherAssignedClassesAndSubjects = async (req, res) => {
  try {
    const teacher = req.teacher;

    const assignments = await TeacherAssignment.find({
      teacher: teacher._id,
      institutionCode: exactRegex(teacher.institutionCode),
      status: "Active",
    })
      .sort({ course: 1, academicYear: 1, semester: 1, section: 1, subject: 1 })
      .lean();

    const enrichedAssignments = await Promise.all(
      assignments.map(async (assignment) => {
        const subjectResolution =
          await resolveSubjectForTeacherAssignment(assignment);
        const resolvedSubject = subjectResolution.ok
          ? subjectResolution.subject
          : null;

        let studentCount = 0;
        if (resolvedSubject) {
          studentCount = await Student.countDocuments({
            institutionCode: exactRegex(assignment.institutionCode),
            course: exactRegex(assignment.course),
            academicYear: exactRegex(assignment.academicYear),
            semester: exactRegex(assignment.semester),
            section: exactRegex(assignment.section),
            selectedSubjects: resolvedSubject._id,
            status: "Active",
          });
        }

        return {
          ...assignment,
          resolvedSubject: resolvedSubject
            ? {
                _id: resolvedSubject._id,
                name: resolvedSubject.name,
                code: resolvedSubject.code,
                subjectType: resolvedSubject.subjectType,
              }
            : null,
          subjectResolved: Boolean(resolvedSubject),
          subjectResolutionError: subjectResolution.ok
            ? ""
            : subjectResolution.message,
          studentCount,
        };
      })
    );

    // Grouped class summary for convenient class -> subject dropdown selection
    const groupedMap = new Map();
    for (const item of enrichedAssignments) {
      const classKey = [
        normalizeCompare(item.institutionCode),
        normalizeCompare(item.course),
        normalizeCompare(item.department),
        normalizeCompare(item.academicYear),
        normalizeCompare(item.semester),
        normalizeCompare(item.section),
      ].join("::");

      if (!groupedMap.has(classKey)) {
        groupedMap.set(classKey, {
          classKey,
          institutionCode: String(item.institutionCode || "")
            .trim()
            .toUpperCase(),
          course: item.course,
          department: item.department,
          academicYear: item.academicYear,
          semester: item.semester,
          section: item.section,
          subjects: [],
        });
      }

      groupedMap.get(classKey).subjects.push({
        teacherAssignmentId: item._id,
        subject: item.subject,
        resolvedSubject: item.resolvedSubject,
        subjectResolved: item.subjectResolved,
        subjectResolutionError: item.subjectResolutionError,
        studentCount: item.studentCount,
      });
    }

    return res.status(200).json({
      success: true,
      total: enrichedAssignments.length,
      assignments: enrichedAssignments,
      classes: Array.from(groupedMap.values()),
    });
  } catch (error) {
    console.error("Get teacher assigned classes for materials error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve assigned classes and subjects.",
    });
  }
};

/**
 * POST /api/study-materials/teacher
 * Upload a new study material or reference link for an active assigned class/subject.
 */
const uploadStudyMaterial = async (req, res) => {
  const uploadedFileName = req.file?.filename || "";

  const cleanupUploadedFile = async () => {
    if (uploadedFileName) {
      await safeDeleteFile(uploadedFileName);
    }
  };

  try {
    const teacher = req.teacher;
    const body = req.body || {};

    const teacherAssignmentId =
      body.teacherAssignmentId || body.teacherAssignment;
    const title = String(body.title || "").trim();
    const description = String(body.description || "").trim();
    const materialType = String(body.materialType || "").trim();
    const externalLink = String(body.externalLink || "").trim();

    if (
      !teacherAssignmentId ||
      !mongoose.Types.ObjectId.isValid(teacherAssignmentId)
    ) {
      await cleanupUploadedFile();
      return res.status(400).json({
        success: false,
        message: "A valid teacherAssignmentId is required.",
      });
    }

    if (!title || title.length < 2 || title.length > 200) {
      await cleanupUploadedFile();
      return res.status(400).json({
        success: false,
        message: "Title must be between 2 and 200 characters.",
      });
    }

    if (description.length > 2000) {
      await cleanupUploadedFile();
      return res.status(400).json({
        success: false,
        message: "Description cannot exceed 2000 characters.",
      });
    }

    if (!MATERIAL_TYPES.includes(materialType)) {
      await cleanupUploadedFile();
      return res.status(400).json({
        success: false,
        message: "Invalid study material type.",
      });
    }

    if (externalLink && !isValidHttpUrl(externalLink)) {
      await cleanupUploadedFile();
      return res.status(400).json({
        success: false,
        message: "External link must be a valid HTTP or HTTPS URL.",
      });
    }

    if (materialType === "Reference Links" && !externalLink) {
      await cleanupUploadedFile();
      return res.status(400).json({
        success: false,
        message:
          "A valid HTTP/HTTPS external link is required for Reference Links.",
      });
    }

    if (!req.file && !externalLink) {
      return res.status(400).json({
        success: false,
        message:
          "Please upload a study material file or provide a valid HTTP/HTTPS link.",
      });
    }

    // Verify active TeacherAssignment owned by logged-in teacher
    const teacherAssignment = await TeacherAssignment.findOne({
      _id: teacherAssignmentId,
      teacher: teacher._id,
      institutionCode: exactRegex(teacher.institutionCode),
      status: "Active",
    }).lean();

    if (!teacherAssignment) {
      await cleanupUploadedFile();
      return res.status(403).json({
        success: false,
        message:
          "You are not authorized to upload materials for this class or subject.",
      });
    }

    // Resolve unambiguous Subject ObjectId from verified TeacherAssignment
    const subjectResolution =
      await resolveSubjectForTeacherAssignment(teacherAssignment);

    if (!subjectResolution.ok) {
      await cleanupUploadedFile();
      return res.status(subjectResolution.status).json({
        success: false,
        message: subjectResolution.message,
      });
    }

    const resolvedSubject = subjectResolution.subject;

    // Derive all academic attributes strictly from verified DB records
    const material = await StudyMaterial.create({
      institutionCode: String(teacherAssignment.institutionCode)
        .trim()
        .toUpperCase(),
      teacherAssignment: teacherAssignment._id,
      teacher: teacher._id,
      course: teacherAssignment.course,
      department: teacherAssignment.department,
      academicYear: teacherAssignment.academicYear,
      semester: teacherAssignment.semester,
      section: teacherAssignment.section,
      subject: resolvedSubject._id,
      subjectName: resolvedSubject.name,
      subjectCode: resolvedSubject.code,
      title,
      description,
      materialType,
      fileUrl: uploadedFileName,
      originalFileName: req.file
        ? req.file.sanitizedOriginalName ||
          sanitizeOriginalFileName(req.file.originalname)
        : "",
      fileSize: req.file ? req.file.size : 0,
      mimeType: req.file ? req.file.mimetype : "",
      externalLink,
      uploadedBy: teacher._id,
      status: "Active",
    });

    const populatedMaterial = await StudyMaterial.findById(material._id)
      .populate("subject", "name code subjectType")
      .populate("teacher", "firstName lastName teacherId")
      .populate(
        "teacherAssignment",
        "course department academicYear semester section subject"
      )
      .lean();

    // Isolated notification dispatch (never fails material upload)
    const notificationSummary =
      await notificationService.sendStudyMaterialNotifications({
        material,
        teacher,
      });

    return res.status(201).json({
      success: true,
      message: "Study material uploaded successfully.",
      material: populatedMaterial || material,
      notificationSummary,
    });
  } catch (error) {
    await cleanupUploadedFile();
    console.error("Upload study material error:", error);

    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to upload study material.",
    });
  }
};

/**
 * GET /api/study-materials/teacher
 * Retrieve study materials uploaded by the logged-in teacher with search, filters, and summary stats.
 */
const getTeacherStudyMaterials = async (req, res) => {
  try {
    const teacher = req.teacher;
    const {
      search = "",
      subject = "",
      materialType = "",
      teacherAssignment = "",
      status = "Active",
    } = req.query;

    const baseFilter = {
      teacher: teacher._id,
      institutionCode: exactRegex(teacher.institutionCode),
    };

    const queryFilter = { ...baseFilter };

    if (status && status !== "all") {
      queryFilter.status = status;
    }

    if (subject) {
      if (mongoose.Types.ObjectId.isValid(subject)) {
        queryFilter.subject = new mongoose.Types.ObjectId(subject);
      } else {
        queryFilter.subjectName = exactRegex(subject);
      }
    }

    if (materialType && materialType !== "all") {
      queryFilter.materialType = materialType;
    }

    if (
      teacherAssignment &&
      mongoose.Types.ObjectId.isValid(teacherAssignment)
    ) {
      queryFilter.teacherAssignment = new mongoose.Types.ObjectId(
        teacherAssignment
      );
    }

    const trimmedSearch = String(search || "").trim();
    if (trimmedSearch) {
      const searchRegex = new RegExp(escapeRegex(trimmedSearch), "i");
      queryFilter.$or = [
        { title: searchRegex },
        { description: searchRegex },
        { subjectName: searchRegex },
        { subjectCode: searchRegex },
        { originalFileName: searchRegex },
      ];
    }

    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [materials, activeSummaryAgg] = await Promise.all([
      StudyMaterial.find(queryFilter)
        .populate("subject", "name code subjectType")
        .populate(
          "teacherAssignment",
          "course department academicYear semester section subject"
        )
        .sort({ createdAt: -1 })
        .lean(),
      StudyMaterial.aggregate([
        {
          $match: {
            teacher: teacher._id,
            institutionCode: String(teacher.institutionCode || "")
              .trim()
              .toUpperCase(),
            status: "Active",
          },
        },
        {
          $group: {
            _id: null,
            totalMaterials: { $sum: 1 },
            totalDownloads: { $sum: "$downloadCount" },
            subjects: { $addToSet: "$subject" },
            recentlyUploaded: {
              $sum: {
                $cond: [{ $gte: ["$createdAt", sevenDaysAgo] }, 1, 0],
              },
            },
          },
        },
      ]),
    ]);

    const aggRow = activeSummaryAgg[0] || {};
    const summary = {
      totalMaterials: aggRow.totalMaterials || 0,
      totalSubjects: Array.isArray(aggRow.subjects)
        ? aggRow.subjects.length
        : 0,
      totalDownloads: aggRow.totalDownloads || 0,
      recentlyUploaded: aggRow.recentlyUploaded || 0,
    };

    return res.status(200).json({
      success: true,
      count: materials.length,
      summary,
      materials,
    });
  } catch (error) {
    console.error("Get teacher study materials error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch study materials.",
    });
  }
};

/**
 * GET /api/study-materials/teacher/stats
 * Retrieve real MongoDB download statistics for the logged-in teacher's study materials.
 */
const getTeacherMaterialStats = async (req, res) => {
  try {
    const teacher = req.teacher;
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const instCode = String(teacher.institutionCode || "")
      .trim()
      .toUpperCase();

    const matchStage = {
      teacher: teacher._id,
      institutionCode: instCode,
      status: "Active",
    };

    const [overviewAgg, bySubject, byType, topMaterials] = await Promise.all([
      StudyMaterial.aggregate([
        { $match: matchStage },
        {
          $group: {
            _id: null,
            totalMaterials: { $sum: 1 },
            totalDownloads: { $sum: "$downloadCount" },
            subjects: { $addToSet: "$subject" },
            recentlyUploaded: {
              $sum: {
                $cond: [{ $gte: ["$createdAt", sevenDaysAgo] }, 1, 0],
              },
            },
          },
        },
      ]),
      StudyMaterial.aggregate([
        { $match: matchStage },
        {
          $group: {
            _id: "$subject",
            subjectName: { $first: "$subjectName" },
            subjectCode: { $first: "$subjectCode" },
            materialCount: { $sum: 1 },
            totalDownloads: { $sum: "$downloadCount" },
          },
        },
        { $sort: { totalDownloads: -1, materialCount: -1 } },
      ]),
      StudyMaterial.aggregate([
        { $match: matchStage },
        {
          $group: {
            _id: "$materialType",
            materialCount: { $sum: 1 },
            totalDownloads: { $sum: "$downloadCount" },
          },
        },
        { $sort: { materialCount: -1 } },
      ]),
      StudyMaterial.find(matchStage)
        .select("materialId title subjectName subjectCode materialType downloadCount createdAt")
        .sort({ downloadCount: -1, createdAt: -1 })
        .limit(10)
        .lean(),
    ]);

    const row = overviewAgg[0] || {};

    return res.status(200).json({
      success: true,
      stats: {
        totalMaterials: row.totalMaterials || 0,
        totalSubjects: Array.isArray(row.subjects) ? row.subjects.length : 0,
        totalDownloads: row.totalDownloads || 0,
        recentlyUploaded: row.recentlyUploaded || 0,
        bySubject,
        byType,
        topMaterials,
      },
    });
  } catch (error) {
    console.error("Get teacher material stats error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch material download statistics.",
    });
  }
};

/**
 * PUT /api/study-materials/teacher/:id
 * Update metadata of a teacher's own study material.
 */
const updateStudyMaterial = async (req, res) => {
  try {
    const { id } = req.params;
    const teacher = req.teacher;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid study material ID.",
      });
    }

    const material = await StudyMaterial.findById(id);

    if (!material) {
      return res.status(404).json({
        success: false,
        message: "Study material not found.",
      });
    }

    if (
      String(material.teacher) !== String(teacher._id) ||
      normalizeCompare(material.institutionCode) !==
        normalizeCompare(teacher.institutionCode)
    ) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to modify another teacher's material.",
      });
    }

    const body = req.body || {};

    if (body.title !== undefined) {
      const nextTitle = String(body.title).trim();
      if (nextTitle.length < 2 || nextTitle.length > 200) {
        return res.status(400).json({
          success: false,
          message: "Title must be between 2 and 200 characters.",
        });
      }
      material.title = nextTitle;
    }

    if (body.description !== undefined) {
      const nextDescription = String(body.description).trim();
      if (nextDescription.length > 2000) {
        return res.status(400).json({
          success: false,
          message: "Description cannot exceed 2000 characters.",
        });
      }
      material.description = nextDescription;
    }

    if (body.materialType !== undefined) {
      const nextType = String(body.materialType).trim();
      if (!MATERIAL_TYPES.includes(nextType)) {
        return res.status(400).json({
          success: false,
          message: "Invalid study material type.",
        });
      }
      material.materialType = nextType;
    }

    if (body.externalLink !== undefined) {
      const nextLink = String(body.externalLink).trim();
      if (nextLink && !isValidHttpUrl(nextLink)) {
        return res.status(400).json({
          success: false,
          message: "External link must be a valid HTTP or HTTPS URL.",
        });
      }
      material.externalLink = nextLink;
    }

    if (body.status !== undefined) {
      if (!["Active", "Archived"].includes(body.status)) {
        return res.status(400).json({
          success: false,
          message: "Status must be Active or Archived.",
        });
      }
      material.status = body.status;
    }

    const nextAssignmentId = body.teacherAssignmentId || body.teacherAssignment;
    if (
      nextAssignmentId &&
      String(nextAssignmentId) !== String(material.teacherAssignment)
    ) {
      if (!mongoose.Types.ObjectId.isValid(nextAssignmentId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid teacherAssignmentId.",
        });
      }

      const newAssignment = await TeacherAssignment.findOne({
        _id: nextAssignmentId,
        teacher: teacher._id,
        institutionCode: exactRegex(teacher.institutionCode),
        status: "Active",
      }).lean();

      if (!newAssignment) {
        return res.status(403).json({
          success: false,
          message:
            "You are not authorized to reassign material to that class or subject.",
        });
      }

      const subjectResolution =
        await resolveSubjectForTeacherAssignment(newAssignment);

      if (!subjectResolution.ok) {
        return res.status(subjectResolution.status).json({
          success: false,
          message: subjectResolution.message,
        });
      }

      material.teacherAssignment = newAssignment._id;
      material.institutionCode = String(newAssignment.institutionCode)
        .trim()
        .toUpperCase();
      material.course = newAssignment.course;
      material.department = newAssignment.department;
      material.academicYear = newAssignment.academicYear;
      material.semester = newAssignment.semester;
      material.section = newAssignment.section;
      material.subject = subjectResolution.subject._id;
      material.subjectName = subjectResolution.subject.name;
      material.subjectCode = subjectResolution.subject.code;
    }

    await material.save();

    const updated = await StudyMaterial.findById(material._id)
      .populate("subject", "name code subjectType")
      .populate(
        "teacherAssignment",
        "course department academicYear semester section subject"
      )
      .lean();

    return res.status(200).json({
      success: true,
      message: "Study material updated successfully.",
      material: updated || material,
    });
  } catch (error) {
    console.error("Update study material error:", error);

    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to update study material.",
    });
  }
};

/**
 * PUT /api/study-materials/teacher/:id/file
 * Replace the uploaded file for an existing study material owned by the logged-in teacher.
 */
const replaceStudyMaterialFile = async (req, res) => {
  const newFileName = req.file?.filename || "";

  const cleanupNewFile = async () => {
    if (newFileName) {
      await safeDeleteFile(newFileName);
    }
  };

  try {
    const { id } = req.params;
    const teacher = req.teacher;

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "A replacement file is required.",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      await cleanupNewFile();
      return res.status(400).json({
        success: false,
        message: "Invalid study material ID.",
      });
    }

    const material = await StudyMaterial.findById(id);

    if (!material) {
      await cleanupNewFile();
      return res.status(404).json({
        success: false,
        message: "Study material not found.",
      });
    }

    if (
      String(material.teacher) !== String(teacher._id) ||
      normalizeCompare(material.institutionCode) !==
        normalizeCompare(teacher.institutionCode)
    ) {
      await cleanupNewFile();
      return res.status(403).json({
        success: false,
        message: "You are not authorized to modify another teacher's material.",
      });
    }

    const previousFileUrl = material.fileUrl;

    material.fileUrl = newFileName;
    material.originalFileName =
      req.file.sanitizedOriginalName ||
      sanitizeOriginalFileName(req.file.originalname);
    material.fileSize = req.file.size;
    material.mimeType = req.file.mimetype;

    await material.save();

    if (previousFileUrl && previousFileUrl !== newFileName) {
      await safeDeleteFile(previousFileUrl);
    }

    const updated = await StudyMaterial.findById(material._id)
      .populate("subject", "name code subjectType")
      .populate(
        "teacherAssignment",
        "course department academicYear semester section subject"
      )
      .lean();

    return res.status(200).json({
      success: true,
      message: "Study material file replaced successfully.",
      material: updated || material,
    });
  } catch (error) {
    await cleanupNewFile();
    console.error("Replace study material file error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to replace study material file.",
    });
  }
};

/**
 * DELETE /api/study-materials/teacher/:id
 * Securely delete a teacher's study material, its bookmarks, and its private file.
 */
const deleteStudyMaterial = async (req, res) => {
  try {
    const { id } = req.params;
    const teacher = req.teacher;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid study material ID.",
      });
    }

    const material = await StudyMaterial.findById(id);

    if (!material) {
      return res.status(404).json({
        success: false,
        message: "Study material not found.",
      });
    }

    if (
      String(material.teacher) !== String(teacher._id) ||
      normalizeCompare(material.institutionCode) !==
        normalizeCompare(teacher.institutionCode)
    ) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to delete another teacher's material.",
      });
    }

    const fileToDelete = material.fileUrl;

    await StudyMaterial.deleteOne({
      _id: material._id,
      teacher: teacher._id,
    });

    await StudyMaterialBookmark.deleteMany({ material: material._id });

    if (fileToDelete) {
      await safeDeleteFile(fileToDelete);
    }

    return res.status(200).json({
      success: true,
      message: "Study material deleted successfully.",
    });
  } catch (error) {
    console.error("Delete study material error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to delete study material.",
    });
  }
};

/**
 * GET /api/study-materials/teacher/:id/preview
 */
const previewTeacherStudyMaterial = async (req, res) => {
  try {
    const { id } = req.params;
    const teacher = req.teacher;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid study material ID.",
      });
    }

    const material = await StudyMaterial.findById(id).lean();
    if (!material) {
      return res.status(404).json({
        success: false,
        message: "Study material not found.",
      });
    }

    if (
      String(material.teacher) !== String(teacher._id) ||
      normalizeCompare(material.institutionCode) !==
        normalizeCompare(teacher.institutionCode)
    ) {
      return res.status(403).json({
        success: false,
        message: "Access denied.",
      });
    }

    if (!material.fileUrl || !isPreviewableMimeType(material.mimeType)) {
      return res.status(400).json({
        success: false,
        message:
          "Inline preview is only supported for PDF, JPG, JPEG, and PNG files.",
      });
    }

    return streamPrivateMaterialFile(res, material, "inline");
  } catch (error) {
    console.error("Preview teacher study material error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to preview study material.",
    });
  }
};

/**
 * GET /api/study-materials/teacher/:id/download
 */
const downloadTeacherStudyMaterial = async (req, res) => {
  try {
    const { id } = req.params;
    const teacher = req.teacher;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid study material ID.",
      });
    }

    const material = await StudyMaterial.findById(id).lean();
    if (!material) {
      return res.status(404).json({
        success: false,
        message: "Study material not found.",
      });
    }

    if (
      String(material.teacher) !== String(teacher._id) ||
      normalizeCompare(material.institutionCode) !==
        normalizeCompare(teacher.institutionCode)
    ) {
      return res.status(403).json({
        success: false,
        message: "Access denied.",
      });
    }

    return streamPrivateMaterialFile(res, material, "attachment");
  } catch (error) {
    console.error("Download teacher study material error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to download study material.",
    });
  }
};

// ==================================================
// STUDENT CONTROLLERS
// ==================================================

/**
 * GET /api/study-materials/student
 * Retrieve eligible study materials for the logged-in student's institution,
 * course, academicYear, semester, section, and enrolled Subject ObjectIds.
 */
const getStudentStudyMaterials = async (req, res) => {
  try {
    const student = await getActiveStudentFromRequest(req);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Active student account not found.",
      });
    }

    if (!studentAcademicProfileComplete(student)) {
      return res.status(400).json({
        success: false,
        message: "Student academic class details are incomplete.",
      });
    }

    const activeSelectedSubjects = (student.selectedSubjects || []).filter(
      (subj) => subj && (!subj.status || subj.status === "Active")
    );
    const enrolledSubjectIds = activeSelectedSubjects.map((subj) => subj._id);

    const bookmarks = await StudyMaterialBookmark.find({
      student: student._id,
    })
      .select("material")
      .lean();
    const bookmarkedIdSet = new Set(
      bookmarks.map((bm) => String(bm.material))
    );

    const enrolledSubjectsResponse = activeSelectedSubjects.map((subj) => ({
      _id: subj._id,
      name: subj.name,
      code: subj.code,
      subjectType: subj.subjectType,
    }));

    if (enrolledSubjectIds.length === 0) {
      return res.status(200).json({
        success: true,
        count: 0,
        summary: {
          availableMaterials: 0,
          enrolledSubjects: 0,
          bookmarkedMaterials: 0,
          recentUploads: 0,
        },
        enrolledSubjects: [],
        materials: [],
      });
    }

    const baseEligibilityFilter = {
      institutionCode: exactRegex(student.institutionCode),
      course: exactRegex(student.course),
      academicYear: exactRegex(student.academicYear),
      semester: exactRegex(student.semester),
      section: exactRegex(student.section),
      subject: { $in: enrolledSubjectIds },
      status: "Active",
    };

    const {
      subject = "",
      materialType = "",
      search = "",
      bookmarkedOnly = "",
      recentOnly = "",
    } = req.query;

    const queryFilter = { ...baseEligibilityFilter };

    if (subject && subject !== "all") {
      if (!mongoose.Types.ObjectId.isValid(subject)) {
        return res.status(400).json({
          success: false,
          message: "Invalid subject filter ID.",
        });
      }

      const subjectRequested = String(subject);
      const isEnrolled = enrolledSubjectIds.some(
        (id) => String(id) === subjectRequested
      );
      if (!isEnrolled) {
        return res.status(403).json({
          success: false,
          message: "You are not enrolled in the requested subject.",
        });
      }

      queryFilter.subject = new mongoose.Types.ObjectId(subjectRequested);
    }

    if (materialType && materialType !== "all") {
      queryFilter.materialType = materialType;
    }

    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    if (recentOnly === "true") {
      queryFilter.createdAt = { $gte: sevenDaysAgo };
    }

    if (bookmarkedOnly === "true") {
      queryFilter._id = {
        $in: Array.from(bookmarkedIdSet).map(
          (id) => new mongoose.Types.ObjectId(id)
        ),
      };
    }

    const trimmedSearch = String(search || "").trim();
    if (trimmedSearch) {
      const searchRegex = new RegExp(escapeRegex(trimmedSearch), "i");
      queryFilter.$or = [
        { title: searchRegex },
        { description: searchRegex },
        { subjectName: searchRegex },
        { subjectCode: searchRegex },
      ];
    }

    const [materials, allEligibleIdsAndDates] = await Promise.all([
      StudyMaterial.find(queryFilter)
        .populate("subject", "name code subjectType")
        .populate("teacher", "firstName lastName teacherId")
        .sort({ createdAt: -1 })
        .lean(),
      StudyMaterial.find(baseEligibilityFilter)
        .select("_id createdAt")
        .lean(),
    ]);

    const eligibleIdSet = new Set(
      allEligibleIdsAndDates.map((item) => String(item._id))
    );

    const eligibleBookmarksCount = bookmarks.filter((bm) =>
      eligibleIdSet.has(String(bm.material))
    ).length;

    const recentUploadsCount = allEligibleIdsAndDates.filter(
      (item) => new Date(item.createdAt) >= sevenDaysAgo
    ).length;

    const formattedMaterials = materials.map((item) => ({
      ...item,
      isBookmarked: bookmarkedIdSet.has(String(item._id)),
      isPreviewable: Boolean(
        item.fileUrl && isPreviewableMimeType(item.mimeType)
      ),
    }));

    return res.status(200).json({
      success: true,
      count: formattedMaterials.length,
      summary: {
        availableMaterials: allEligibleIdsAndDates.length,
        enrolledSubjects: enrolledSubjectIds.length,
        bookmarkedMaterials: eligibleBookmarksCount,
        recentUploads: recentUploadsCount,
      },
      enrolledSubjects: enrolledSubjectsResponse,
      materials: formattedMaterials,
    });
  } catch (error) {
    console.error("Get student study materials error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve study materials.",
    });
  }
};

/**
 * GET /api/study-materials/student/bookmarks
 * Retrieve all eligible study materials bookmarked by the logged-in student.
 */
const getStudentBookmarks = async (req, res) => {
  try {
    const student = await getActiveStudentFromRequest(req);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Active student account not found.",
      });
    }

    const bookmarks = await StudyMaterialBookmark.find({
      student: student._id,
    })
      .populate({
        path: "material",
        populate: [
          { path: "subject", select: "name code subjectType" },
          { path: "teacher", select: "firstName lastName teacherId" },
        ],
      })
      .sort({ createdAt: -1 })
      .lean();

    const materials = [];
    for (const bm of bookmarks) {
      if (bm.material && verifyStudentEligibilityForMaterial(student, bm.material)) {
        materials.push({
          ...bm.material,
          isBookmarked: true,
          bookmarkedAt: bm.createdAt,
          isPreviewable: Boolean(
            bm.material.fileUrl && isPreviewableMimeType(bm.material.mimeType)
          ),
        });
      }
    }

    return res.status(200).json({
      success: true,
      count: materials.length,
      materials,
    });
  } catch (error) {
    console.error("Get student bookmarks error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve bookmarked materials.",
    });
  }
};

/**
 * GET /api/study-materials/student/:id
 * Retrieve single study material details if student is eligible.
 */
const getStudentStudyMaterialById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid study material ID.",
      });
    }

    const student = await getActiveStudentFromRequest(req);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Active student account not found.",
      });
    }

    const material = await StudyMaterial.findById(id)
      .populate("subject", "name code subjectType")
      .populate("teacher", "firstName lastName teacherId department")
      .lean();

    if (!material || material.status !== "Active") {
      return res.status(404).json({
        success: false,
        message: "Study material not found.",
      });
    }

    if (!verifyStudentEligibilityForMaterial(student, material)) {
      return res.status(403).json({
        success: false,
        message: "You do not have access to this study material.",
      });
    }

    const bookmark = await StudyMaterialBookmark.findOne({
      student: student._id,
      material: material._id,
    }).lean();

    return res.status(200).json({
      success: true,
      material: {
        ...material,
        isBookmarked: Boolean(bookmark),
        isPreviewable: Boolean(
          material.fileUrl && isPreviewableMimeType(material.mimeType)
        ),
      },
    });
  } catch (error) {
    console.error("Get student study material details error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve study material details.",
    });
  }
};

/**
 * GET /api/study-materials/student/:id/preview
 * Authorized inline preview for PDF and image study materials.
 */
const previewStudentStudyMaterial = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid study material ID.",
      });
    }

    const student = await getActiveStudentFromRequest(req);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Active student account not found.",
      });
    }

    const material = await StudyMaterial.findById(id).lean();
    if (!material || material.status !== "Active") {
      return res.status(404).json({
        success: false,
        message: "Study material not found.",
      });
    }

    if (!verifyStudentEligibilityForMaterial(student, material)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to preview this study material.",
      });
    }

    if (!material.fileUrl || !isPreviewableMimeType(material.mimeType)) {
      return res.status(400).json({
        success: false,
        message:
          "Inline preview is only supported for PDF, JPG, JPEG, and PNG files. Please download the file instead.",
      });
    }

    return streamPrivateMaterialFile(res, material, "inline");
  } catch (error) {
    console.error("Preview student study material error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to preview study material.",
    });
  }
};

/**
 * GET /api/study-materials/student/:id/download
 * Authorized file download with atomic download counter increment.
 */
const downloadStudentStudyMaterial = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid study material ID.",
      });
    }

    const student = await getActiveStudentFromRequest(req);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Active student account not found.",
      });
    }

    const material = await StudyMaterial.findById(id).lean();
    if (!material || material.status !== "Active") {
      return res.status(404).json({
        success: false,
        message: "Study material not found.",
      });
    }

    if (!verifyStudentEligibilityForMaterial(student, material)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to download this study material.",
      });
    }

    if (!material.fileUrl) {
      return res.status(404).json({
        success: false,
        message: "No downloadable file is attached to this material.",
      });
    }

    // Verify private file exists on disk before incrementing counter
    try {
      const filePath = resolvePrivateFilePath(material.fileUrl);
      const stat = await fs.promises.stat(filePath);
      if (!stat.isFile()) {
        return res.status(404).json({
          success: false,
          message: "Study material file not found.",
        });
      }
    } catch {
      return res.status(404).json({
        success: false,
        message: "Study material file is unavailable.",
      });
    }

    await StudyMaterial.updateOne(
      { _id: material._id },
      { $inc: { downloadCount: 1 } }
    );

    return streamPrivateMaterialFile(res, material, "attachment");
  } catch (error) {
    console.error("Download student study material error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to download study material.",
    });
  }
};

/**
 * POST /api/study-materials/student/:id/bookmark
 * Atomically bookmark an eligible study material for the logged-in student.
 */
const addStudentBookmark = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid study material ID.",
      });
    }

    const student = await getActiveStudentFromRequest(req);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Active student account not found.",
      });
    }

    const material = await StudyMaterial.findById(id).lean();
    if (!material || material.status !== "Active") {
      return res.status(404).json({
        success: false,
        message: "Study material not found.",
      });
    }

    if (!verifyStudentEligibilityForMaterial(student, material)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to bookmark this study material.",
      });
    }

    const bookmark = await StudyMaterialBookmark.findOneAndUpdate(
      {
        student: student._id,
        material: material._id,
      },
      {
        $setOnInsert: {
          student: student._id,
          material: material._id,
          institutionCode: String(student.institutionCode || "")
            .trim()
            .toUpperCase(),
        },
      },
      {
        upsert: true,
        returnDocument: "after",
      }
    );

    return res.status(200).json({
      success: true,
      message: "Study material bookmarked.",
      isBookmarked: true,
      bookmark,
    });
  } catch (error) {
    console.error("Add student bookmark error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to bookmark study material.",
    });
  }
};

/**
 * DELETE /api/study-materials/student/:id/bookmark
 * Remove a bookmark for the logged-in student.
 */
const removeStudentBookmark = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid study material ID.",
      });
    }

    const student = await getActiveStudentFromRequest(req);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Active student account not found.",
      });
    }

    await StudyMaterialBookmark.deleteOne({
      student: student._id,
      material: id,
    });

    return res.status(200).json({
      success: true,
      message: "Bookmark removed.",
      isBookmarked: false,
    });
  } catch (error) {
    console.error("Remove student bookmark error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to remove bookmark.",
    });
  }
};

module.exports = {
  getTeacherAssignedClassesAndSubjects,
  uploadStudyMaterial,
  getTeacherStudyMaterials,
  getTeacherMaterialStats,
  updateStudyMaterial,
  replaceStudyMaterialFile,
  deleteStudyMaterial,
  previewTeacherStudyMaterial,
  downloadTeacherStudyMaterial,
  getStudentStudyMaterials,
  getStudentBookmarks,
  getStudentStudyMaterialById,
  previewStudentStudyMaterial,
  downloadStudentStudyMaterial,
  addStudentBookmark,
  removeStudentBookmark,
};