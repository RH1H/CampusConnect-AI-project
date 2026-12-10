
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");

const LearningDocument = require("../models/LearningDocument");
const DocumentChunk = require("../models/DocumentChunk");
const StudyMaterial = require("../models/StudyMaterial");
const Subject = require("../models/Subject");
const Student = require("../models/Student");
const { getLearningSettings } = require("../models/LearningSettings");
const {
  resolveLearningFilePath,
  safeDeleteLearningFile,
  sanitizeOriginalFilename,
} = require("../middleware/learningUpload");
const { resolvePrivateFilePath } = require("../middleware/studyMaterialUpload");
const {
  enqueueDocumentProcessing,
} = require("../services/documentProcessingService");

const escapeRegex = (val) =>
  String(val ?? "").trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const exactRegex = (val) => new RegExp(`^${escapeRegex(val)}$`, "i");

const normalizeLower = (val) => String(val ?? "").trim().toLowerCase();

const inferSupportedFileType = (originalFileName = "", mimeType = "") => {
  const ext = path.extname(String(originalFileName)).toLowerCase();
  const mime = normalizeLower(mimeType);
  if (ext === ".pdf" || mime === "application/pdf") return "pdf";
  if (
    ext === ".docx" ||
    mime ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return "docx";
  }
  if (ext === ".txt" || mime === "text/plain") return "txt";
  return null;
};

/**
 * Verify whether a student is eligible for a teacher StudyMaterial
 * (matches studyMaterialController rules: cohort + selectedSubjects).
 */
const isStudentEligibleForStudyMaterial = (student, material) => {
  if (!student || student.status !== "Active" || !material || material.status !== "Active") {
    return false;
  }

  const fields = [
    "institutionCode",
    "course",
    "academicYear",
    "semester",
    "section",
  ];
  const cohortMatch = fields.every(
    (f) => normalizeLower(student[f]) !== "" && normalizeLower(student[f]) === normalizeLower(material[f])
  );
  if (!cohortMatch) return false;

  const materialSubjectId = String(material.subject?._id || material.subject || "");
  if (!materialSubjectId) return false;

  const enrolledIds = new Set(
    (student.selectedSubjects || []).map((id) => String(id?._id || id))
  );
  return enrolledIds.has(materialSubjectId);
};

/**
 * Verify read/manage access to a specific LearningDocument.
 */
const checkLearningDocumentAccess = async (learningUser, doc, { requireOwner = false } = {}) => {
  if (!doc || !learningUser) return false;

  if (normalizeLower(doc.institutionCode) !== normalizeLower(learningUser.institutionCode)) {
    return false;
  }

  const isOwner =
    String(doc.uploadedBy) === String(learningUser.objectId) &&
    doc.userRole === learningUser.role;

  if (requireOwner) return isOwner;
  if (isOwner) return true;

  if (learningUser.role === "student" && doc.visibility === "subject_students") {
    const student = await Student.findById(learningUser.objectId)
      .select(
        "institutionCode course academicYear semester section selectedSubjects status"
      )
      .lean();
    if (!student || student.status !== "Active") return false;

    const cohortMatch = ["course", "academicYear", "semester", "section"].every(
      (f) => normalizeLower(student[f]) === normalizeLower(doc[f])
    );
    if (!cohortMatch) return false;

    const enrolledIds = new Set(
      (student.selectedSubjects || []).map((id) => String(id?._id || id))
    );
    return doc.subject && enrolledIds.has(String(doc.subject));
  }

  return false;
};

/**
 * POST /api/learning/documents/upload
 */
const uploadLearningDocument = async (req, res) => {
  const uploadedKey = req.file?.filename || "";

  const cleanupFile = async () => {
    if (uploadedKey) await safeDeleteLearningFile(uploadedKey);
  };

  try {
    const user = req.learningUser;
    const settings = await getLearningSettings(user.institutionCode);

    const currentUserDocsCount = await LearningDocument.countDocuments({
      uploadedBy: user.objectId,
      userRole: user.role,
    });

    if (currentUserDocsCount >= Number(settings.maxDocumentsPerUser || 25)) {
      await cleanupFile();
      return res.status(400).json({
        success: false,
        message: `Document quota reached (${settings.maxDocumentsPerUser} documents). Please delete older documents first.`,
      });
    }

    const filePath = resolveLearningFilePath(uploadedKey);
    const fileBuffer = await fs.promises.readFile(filePath);
    const contentHash = crypto.createHash("sha256").update(fileBuffer).digest("hex");

    // Duplicate detection for same user + same file content
    const duplicateDoc = await LearningDocument.findOne({
      uploadedBy: user.objectId,
      userRole: user.role,
      contentHash,
      processingStatus: { $in: ["Pending", "Processing", "Ready"] },
    }).lean();

    if (duplicateDoc) {
      await cleanupFile();
      return res.status(200).json({
        success: true,
        duplicateDetected: true,
        message: "This document has already been uploaded and indexed.",
        document: duplicateDoc,
      });
    }

    const rawTitle = String(req.body?.title || "").trim();
    const fallbackTitle = path.basename(
      req.file.sanitizedOriginalName || req.file.originalname,
      path.extname(req.file.originalname)
    );
    const title = (rawTitle || fallbackTitle || "Study Document").slice(0, 200);

    let subjectDoc = null;
    const requestedSubjectId = String(req.body?.subjectId || "").trim();
    if (requestedSubjectId) {
      if (!mongoose.Types.ObjectId.isValid(requestedSubjectId)) {
        await cleanupFile();
        return res.status(400).json({
          success: false,
          message: "Invalid subjectId.",
        });
      }
      subjectDoc = await Subject.findOne({
        _id: requestedSubjectId,
        institutionCode: exactRegex(user.institutionCode),
        status: "Active",
      })
        .select("_id name code")
        .lean();

      if (!subjectDoc) {
        await cleanupFile();
        return res.status(404).json({
          success: false,
          message: "Selected subject not found in your institution.",
        });
      }
    }

    const visibility =
      user.role === "teacher" ? "teacher_private" : "private_student";
    const uploadedByModel = user.role === "teacher" ? "Teacher" : "Student";

    const document = await LearningDocument.create({
      title,
      originalFilename: req.file.sanitizedOriginalName,
      fileType: req.file.learningFileType,
      mimeType: req.file.mimetype,
      fileSize: req.file.size,
      uploadedBy: user.objectId,
      uploadedByModel,
      userRole: user.role,
      institutionCode: user.institutionCode,
      subject: subjectDoc?._id || null,
      subjectName: subjectDoc?.name || "",
      subjectCode: subjectDoc?.code || "",
      storageLocation: "learning_private",
      fileStorageKey: uploadedKey,
      contentHash,
      processingStatus: "Pending",
      visibility,
      accessScope: "student_personal",
    });

    enqueueDocumentProcessing(document._id);

    return res.status(202).json({
      success: true,
      message: "Document uploaded and queued for AI processing.",
      document,
    });
  } catch (error) {
    await cleanupFile();
    console.error("Upload learning document error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to upload learning document.",
    });
  }
};

/**
 * POST /api/learning/documents/import-material
 * Student imports an eligible StudyMaterial, or Teacher enables AI indexing on their own StudyMaterial.
 */
const importStudyMaterial = async (req, res) => {
  try {
    const user = req.learningUser;
    const { studyMaterialId } = req.body || {};

    if (!studyMaterialId || !mongoose.Types.ObjectId.isValid(studyMaterialId)) {
      return res.status(400).json({
        success: false,
        message: "Valid studyMaterialId is required.",
      });
    }

    const material = await StudyMaterial.findById(studyMaterialId).lean();
    if (!material || material.status !== "Active") {
      return res.status(404).json({
        success: false,
        message: "Study material not found or inactive.",
      });
    }

    if (!material.fileUrl) {
      return res.status(400).json({
        success: false,
        message:
          "This study material is an external link and has no uploaded file to index.",
      });
    }

    const fileType = inferSupportedFileType(
      material.originalFileName || material.fileUrl,
      material.mimeType
    );
    if (!fileType) {
      return res.status(400).json({
        success: false,
        message:
          "Only PDF, DOCX, and TXT study materials are supported for AI Learning indexing.",
      });
    }

    // Verify private source file exists on disk
    try {
      const sourcePath = resolvePrivateFilePath(material.fileUrl);
      await fs.promises.access(sourcePath, fs.constants.R_OK);
    } catch {
      return res.status(404).json({
        success: false,
        message: "Source study material file is unavailable on storage.",
      });
    }

    if (user.role === "student") {
      const student = await Student.findById(user.objectId)
        .select(
          "institutionCode course academicYear semester section selectedSubjects status"
        )
        .lean();

      if (!isStudentEligibleForStudyMaterial(student, material)) {
        return res.status(403).json({
          success: false,
          message: "You are not authorized to import this study material.",
        });
      }

      // Reuse teacher-indexed shared document if already available
      const sharedReady = await LearningDocument.findOne({
        sourceStudyMaterial: material._id,
        visibility: "subject_students",
        institutionCode: exactRegex(material.institutionCode),
      }).lean();

      if (sharedReady) {
        return res.status(200).json({
          success: true,
          alreadyIndexed: true,
          message: "This study material is already AI-indexed for your class.",
          document: sharedReady,
        });
      }

      // Otherwise check student's own imported reference
      const existingStudentImport = await LearningDocument.findOne({
        uploadedBy: user.objectId,
        userRole: "student",
        sourceStudyMaterial: material._id,
      }).lean();

      if (existingStudentImport) {
        if (existingStudentImport.processingStatus === "Failed") {
          await LearningDocument.updateOne(
            { _id: existingStudentImport._id },
            { $set: { processingStatus: "Pending", processingError: "" } }
          );
          enqueueDocumentProcessing(existingStudentImport._id, { force: true });
        }
        return res.status(200).json({
          success: true,
          alreadyIndexed: existingStudentImport.processingStatus === "Ready",
          message: "Study material already added to your AI Learning library.",
          document: existingStudentImport,
        });
      }

      const document = await LearningDocument.create({
        title: material.title,
        originalFilename:
          material.originalFileName || `${material.title}.${fileType}`,
        fileType,
        mimeType: material.mimeType || "application/pdf",
        fileSize: material.fileSize || 1,
        uploadedBy: user.objectId,
        uploadedByModel: "Student",
        userRole: "student",
        institutionCode: String(material.institutionCode).toUpperCase(),
        subject: material.subject,
        subjectName: material.subjectName || "",
        subjectCode: material.subjectCode || "",
        sourceStudyMaterial: material._id,
        course: material.course,
        academicYear: material.academicYear,
        semester: material.semester,
        section: material.section,
        storageLocation: "study_material_private",
        fileStorageKey: material.fileUrl,
        processingStatus: "Pending",
        visibility: "private_student",
        accessScope: "study_material",
      });

      enqueueDocumentProcessing(document._id);

      return res.status(202).json({
        success: true,
        message: "Study material imported and queued for AI indexing.",
        document,
      });
    }

    if (user.role === "teacher") {
      if (
        String(material.teacher) !== String(user.objectId) ||
        normalizeLower(material.institutionCode) !== normalizeLower(user.institutionCode)
      ) {
        return res.status(403).json({
          success: false,
          message: "Teachers can only enable AI indexing for their own study materials.",
        });
      }

      const existingTeacherIndexed = await LearningDocument.findOne({
        sourceStudyMaterial: material._id,
        visibility: "subject_students",
      });

      if (existingTeacherIndexed) {
        if (existingTeacherIndexed.processingStatus === "Failed") {
          existingTeacherIndexed.processingStatus = "Pending";
          existingTeacherIndexed.processingError = "";
          await existingTeacherIndexed.save();
          enqueueDocumentProcessing(existingTeacherIndexed._id, { force: true });
        }
        return res.status(200).json({
          success: true,
          message: "AI indexing already configured for this study material.",
          document: existingTeacherIndexed,
        });
      }

      const document = await LearningDocument.create({
        title: material.title,
        originalFilename:
          material.originalFileName || `${material.title}.${fileType}`,
        fileType,
        mimeType: material.mimeType || "application/pdf",
        fileSize: material.fileSize || 1,
        uploadedBy: user.objectId,
        uploadedByModel: "Teacher",
        userRole: "teacher",
        institutionCode: String(material.institutionCode).toUpperCase(),
        subject: material.subject,
        subjectName: material.subjectName || "",
        subjectCode: material.subjectCode || "",
        sourceStudyMaterial: material._id,
        course: material.course,
        academicYear: material.academicYear,
        semester: material.semester,
        section: material.section,
        storageLocation: "study_material_private",
        fileStorageKey: material.fileUrl,
        processingStatus: "Pending",
        visibility: "subject_students",
        accessScope: "study_material",
      });

      enqueueDocumentProcessing(document._id);

      return res.status(202).json({
        success: true,
        message: "Study material queued for AI indexing for assigned students.",
        document,
      });
    }

    return res.status(403).json({
      success: false,
      message: "Access denied.",
    });
  } catch (error) {
    console.error("Import study material error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to import study material for AI learning.",
    });
  }
};

/**
 * GET /api/learning/documents/available-materials
 * List authorized StudyMaterials eligible for AI Learning import/indexing.
 */
const getAvailableStudyMaterials = async (req, res) => {
  try {
    const user = req.learningUser;
    let materials = [];

    if (user.role === "student") {
      const student = await Student.findById(user.objectId)
        .select(
          "institutionCode course academicYear semester section selectedSubjects status"
        )
        .lean();

      if (!student || student.status !== "Active") {
        return res.status(403).json({
          success: false,
          message: "Active student account required.",
        });
      }

      const enrolledIds = (student.selectedSubjects || []).filter((id) =>
        mongoose.Types.ObjectId.isValid(String(id))
      );
      if (enrolledIds.length === 0) {
        return res.status(200).json({ success: true, materials: [] });
      }

      materials = await StudyMaterial.find({
        institutionCode: exactRegex(student.institutionCode),
        course: exactRegex(student.course),
        academicYear: exactRegex(student.academicYear),
        semester: exactRegex(student.semester),
        section: exactRegex(student.section),
        subject: { $in: enrolledIds },
        status: "Active",
        fileUrl: { $ne: "" },
      })
        .select(
          "_id title materialType subject subjectName subjectCode originalFileName mimeType fileSize createdAt"
        )
        .sort({ createdAt: -1 })
        .lean();
    } else if (user.role === "teacher") {
      materials = await StudyMaterial.find({
        teacher: user.objectId,
        institutionCode: exactRegex(user.institutionCode),
        status: "Active",
        fileUrl: { $ne: "" },
      })
        .select(
          "_id title materialType subject subjectName subjectCode course semester section originalFileName mimeType fileSize createdAt"
        )
        .sort({ createdAt: -1 })
        .lean();
    }

    const supportedMaterials = materials.filter((m) =>
      Boolean(inferSupportedFileType(m.originalFileName, m.mimeType))
    );
    const matIds = supportedMaterials.map((m) => m._id);

    const indexedDocs = matIds.length
      ? await LearningDocument.find({
          sourceStudyMaterial: { $in: matIds },
          $or: [
            { visibility: "subject_students" },
            { uploadedBy: user.objectId, userRole: user.role },
          ],
        })
          .select("_id sourceStudyMaterial processingStatus totalChunks")
          .lean()
      : [];

    const indexedMap = new Map(
      indexedDocs.map((d) => [String(d.sourceStudyMaterial), d])
    );

    const enriched = supportedMaterials.map((m) => {
      const linked = indexedMap.get(String(m._id));
      return {
        ...m,
        learningDocumentId: linked?._id || null,
        aiStatus: linked?.processingStatus || "Not Indexed",
        totalChunks: linked?.totalChunks || 0,
      };
    });

    return res.status(200).json({
      success: true,
      count: enriched.length,
      materials: enriched,
    });
  } catch (error) {
    console.error("Get available study materials error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load available study materials.",
    });
  }
};

/**
 * GET /api/learning/documents
 */
const getLearningDocuments = async (req, res) => {
  try {
    const user = req.learningUser;
    const {
      subjectId = "",
      status = "",
      accessScope = "",
      search = "",
      page = 1,
      limit = 25,
    } = req.query;

    let filter = {
      institutionCode: exactRegex(user.institutionCode),
    };

    if (user.role === "student") {
      const student = await Student.findById(user.objectId)
        .select("course academicYear semester section selectedSubjects status")
        .lean();
      if (!student || student.status !== "Active") {
        return res.status(403).json({
          success: false,
          message: "Active student account required.",
        });
      }

      const enrolledIds = (student.selectedSubjects || []).filter((id) =>
        mongoose.Types.ObjectId.isValid(String(id))
      );

      const orConditions = [
        {
          uploadedBy: user.objectId,
          userRole: "student",
          visibility: "private_student",
        },
      ];
      if (enrolledIds.length > 0) {
        orConditions.push({
          visibility: "subject_students",
          course: exactRegex(student.course),
          academicYear: exactRegex(student.academicYear),
          semester: exactRegex(student.semester),
          section: exactRegex(student.section),
          subject: { $in: enrolledIds },
        });
      }
      filter.$or = orConditions;
    } else if (user.role === "teacher") {
      filter.uploadedBy = user.objectId;
      filter.userRole = "teacher";
    } else {
      return res.status(403).json({
        success: false,
        message: "Access denied.",
      });
    }

    if (subjectId && subjectId !== "all") {
      if (!mongoose.Types.ObjectId.isValid(subjectId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid subjectId filter.",
        });
      }
      filter.subject = new mongoose.Types.ObjectId(subjectId);
    }

    if (
      status &&
      ["Pending", "Processing", "Ready", "Failed"].includes(status)
    ) {
      filter.processingStatus = status;
    }

    if (
      accessScope &&
      ["student_personal", "study_material"].includes(accessScope)
    ) {
      filter.accessScope = accessScope;
    }

    const trimmedSearch = String(search || "").trim();
    if (trimmedSearch) {
      const rx = new RegExp(escapeRegex(trimmedSearch), "i");
      filter.$and = [
        {
          $or: [
            { title: rx },
            { originalFilename: rx },
            { subjectName: rx },
            { subjectCode: rx },
          ],
        },
      ];
    }

    const parsedPage = Math.max(1, parseInt(page, 10) || 1);
    const parsedLimit = Math.min(Math.max(1, parseInt(limit, 10) || 25), 100);
    const skip = (parsedPage - 1) * parsedLimit;

    const [documents, total] = await Promise.all([
      LearningDocument.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parsedLimit)
        .lean(),
      LearningDocument.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      page: parsedPage,
      limit: parsedLimit,
      total,
      hasMore: total > skip + documents.length,
      documents,
    });
  } catch (error) {
    console.error("Get learning documents error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch learning documents.",
    });
  }
};

/**
 * GET /api/learning/documents/:id
 */
const getLearningDocumentById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid document ID.",
      });
    }

    const doc = await LearningDocument.findById(id).lean();
    if (!doc) {
      return res.status(404).json({
        success: false,
        message: "Learning document not found.",
      });
    }

    const allowed = await checkLearningDocumentAccess(req.learningUser, doc);
    if (!allowed) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to access this document.",
      });
    }

    const sampleChunks = await DocumentChunk.find({ documentId: doc._id })
      .select("chunkIndex pageNumber pageRange tokenEstimate")
      .sort({ chunkIndex: 1 })
      .limit(20)
      .lean();

    return res.status(200).json({
      success: true,
      document: doc,
      chunksPreview: sampleChunks,
    });
  } catch (error) {
    console.error("Get learning document by ID error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load learning document.",
    });
  }
};

/**
 * GET /api/learning/documents/:id/status
 */
const getLearningDocumentStatus = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid document ID.",
      });
    }

    const doc = await LearningDocument.findById(id)
      .select(
        "_id learningDocId title institutionCode uploadedBy userRole visibility subject course academicYear semester section processingStatus processingError ocrRequired totalPages totalChunks processedAt"
      )
      .lean();

    if (!doc) {
      return res.status(404).json({
        success: false,
        message: "Learning document not found.",
      });
    }

    const allowed = await checkLearningDocumentAccess(req.learningUser, doc);
    if (!allowed) {
      return res.status(403).json({
        success: false,
        message: "Access denied.",
      });
    }

    return res.status(200).json({
      success: true,
      status: {
        _id: doc._id,
        learningDocId: doc.learningDocId,
        title: doc.title,
        processingStatus: doc.processingStatus,
        processingError: doc.processingError,
        ocrRequired: doc.ocrRequired,
        totalPages: doc.totalPages,
        totalChunks: doc.totalChunks,
        processedAt: doc.processedAt,
      },
    });
  } catch (error) {
    console.error("Get document status error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to check document status.",
    });
  }
};

/**
 * POST /api/learning/documents/:id/reprocess
 */
const reprocessLearningDocument = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid document ID.",
      });
    }

    const doc = await LearningDocument.findById(id);
    if (!doc) {
      return res.status(404).json({
        success: false,
        message: "Learning document not found.",
      });
    }

    const isOwner = await checkLearningDocumentAccess(req.learningUser, doc, {
      requireOwner: true,
    });
    if (!isOwner) {
      return res.status(403).json({
        success: false,
        message: "Only the document owner can reprocess this document.",
      });
    }

    if (doc.processingStatus === "Processing") {
      return res.status(409).json({
        success: false,
        message: "Document is already being processed.",
      });
    }

    doc.processingStatus = "Pending";
    doc.processingError = "";
    doc.ocrRequired = false;
    await doc.save();

    enqueueDocumentProcessing(doc._id, { force: true });

    return res.status(202).json({
      success: true,
      message: "Document queued for reprocessing.",
      document: doc,
    });
  } catch (error) {
    console.error("Reprocess learning document error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to queue document for reprocessing.",
    });
  }
};

/**
 * GET /api/learning/documents/:id/file
 * Authenticated file download/inline preview.
 */
const streamLearningDocumentFile = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid document ID.",
      });
    }

    const doc = await LearningDocument.findById(id).lean();
    if (!doc) {
      return res.status(404).json({
        success: false,
        message: "Learning document not found.",
      });
    }

    const allowed = await checkLearningDocumentAccess(req.learningUser, doc);
    if (!allowed) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to access this document file.",
      });
    }

    const filePath =
      doc.storageLocation === "study_material_private"
        ? resolvePrivateFilePath(doc.fileStorageKey)
        : resolveLearningFilePath(doc.fileStorageKey);

    try {
      const stat = await fs.promises.stat(filePath);
      if (!stat.isFile()) {
        return res.status(404).json({
          success: false,
          message: "Document file not found.",
        });
      }
    } catch {
      return res.status(404).json({
        success: false,
        message: "Document file is unavailable.",
      });
    }

    const safeName = sanitizeOriginalFilename(
      doc.originalFilename || `${doc.title}.${doc.fileType}`
    ).replace(/"/g, "");
    const disposition =
      req.query.preview === "true" && doc.fileType === "pdf"
        ? "inline"
        : "attachment";

    res.setHeader("Content-Type", doc.mimeType || "application/octet-stream");
    res.setHeader(
      "Content-Disposition",
      `${disposition}; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(safeName)}`
    );
    res.setHeader("Access-Control-Expose-Headers", "Content-Disposition");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");

    const stream = fs.createReadStream(filePath);
    stream.on("error", () => {
      if (!res.headersSent) {
        res.status(500).json({
          success: false,
          message: "Failed to stream document.",
        });
      }
    });
    return stream.pipe(res);
  } catch (error) {
    console.error("Stream learning document file error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve document file.",
    });
  }
};

/**
 * DELETE /api/learning/documents/:id
 * Deletes document, all associated DocumentChunk vectors, and private file (if owned in learning_private).
 */
const deleteLearningDocument = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid document ID.",
      });
    }

    const doc = await LearningDocument.findById(id);
    if (!doc) {
      return res.status(404).json({
        success: false,
        message: "Learning document not found.",
      });
    }

    const isOwner = await checkLearningDocumentAccess(req.learningUser, doc, {
      requireOwner: true,
    });
    if (!isOwner) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to delete this document.",
      });
    }

    // Delete all vector chunks first
    await DocumentChunk.deleteMany({ documentId: doc._id });
    await LearningDocument.deleteOne({ _id: doc._id });

    // Only delete file on disk if stored in learning_private (never delete teacher's StudyMaterial file)
    if (doc.storageLocation === "learning_private" && doc.fileStorageKey) {
      await safeDeleteLearningFile(doc.fileStorageKey);
    }

    return res.status(200).json({
      success: true,
      message: "Learning document and associated vector embeddings deleted.",
    });
  } catch (error) {
    console.error("Delete learning document error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to delete learning document.",
    });
  }
};

module.exports = {
  uploadLearningDocument,
  importStudyMaterial,
  getAvailableStudyMaterials,
  getLearningDocuments,
  getLearningDocumentById,
  getLearningDocumentStatus,
  reprocessLearningDocument,
  streamLearningDocumentFile,
  deleteLearningDocument,
  checkLearningDocumentAccess,
};