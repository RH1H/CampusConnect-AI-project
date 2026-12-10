
const crypto = require("crypto");
const mongoose = require("mongoose");

const PROCESSING_STATUSES = ["Pending", "Processing", "Ready", "Failed"];
const FILE_TYPES = ["pdf", "txt", "docx"];
const VISIBILITIES = ["private_student", "subject_students", "teacher_private"];
const ACCESS_SCOPES = ["student_personal", "study_material"];

const generateLearningDocId = () =>
  `LDOC-${Date.now().toString(36).toUpperCase()}-${crypto
    .randomBytes(3)
    .toString("hex")
    .toUpperCase()}`;

const learningDocumentSchema = new mongoose.Schema(
  {
    learningDocId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      default: generateLearningDocId,
    },
    title: {
      type: String,
      required: [true, "Document title is required."],
      trim: true,
      minlength: [2, "Document title must be at least 2 characters."],
      maxlength: [200, "Document title cannot exceed 200 characters."],
    },
    originalFilename: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },
    fileType: {
      type: String,
      enum: FILE_TYPES,
      required: true,
    },
    mimeType: {
      type: String,
      required: true,
      trim: true,
    },
    fileSize: {
      type: Number,
      required: true,
      min: 1,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      refPath: "uploadedByModel",
      required: true,
    },
    uploadedByModel: {
      type: String,
      enum: ["Student", "Teacher", "Admin"],
      required: true,
    },
    userRole: {
      type: String,
      enum: ["student", "teacher", "admin"],
      required: true,
    },
    institutionCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    subject: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Subject",
      default: null,
    },
    subjectName: {
      type: String,
      trim: true,
      default: "",
    },
    subjectCode: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
    },
    sourceStudyMaterial: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "StudyMaterial",
      default: null,
    },
    // Cached cohort scope when linked to a teacher-indexed StudyMaterial
    course: {
      type: String,
      trim: true,
      default: "",
    },
    academicYear: {
      type: String,
      trim: true,
      default: "",
    },
    semester: {
      type: String,
      trim: true,
      default: "",
    },
    section: {
      type: String,
      trim: true,
      default: "",
    },
    storageLocation: {
      type: String,
      enum: ["learning_private", "study_material_private"],
      required: true,
      default: "learning_private",
    },
    fileStorageKey: {
      type: String,
      required: true,
      trim: true,
    },
    contentHash: {
      type: String,
      trim: true,
      default: "",
    },
    chunkingConfigHash: {
      type: String,
      trim: true,
      default: "",
    },
    embeddingModel: {
      type: String,
      trim: true,
      default: "",
    },
    embeddingDimensions: {
      type: Number,
      default: 768,
    },
    embeddingVersion: {
      type: String,
      trim: true,
      default: "v1",
    },
    totalPages: {
      type: Number,
      min: 0,
      default: 0,
    },
    processingStatus: {
      type: String,
      enum: PROCESSING_STATUSES,
      default: "Pending",
    },
    processingError: {
      type: String,
      trim: true,
      default: "",
    },
    ocrRequired: {
      type: Boolean,
      default: false,
    },
    processingAttempts: {
      type: Number,
      min: 0,
      default: 0,
    },
    totalChunks: {
      type: Number,
      min: 0,
      default: 0,
    },
    visibility: {
      type: String,
      enum: VISIBILITIES,
      required: true,
      default: "private_student",
    },
    accessScope: {
      type: String,
      enum: ACCESS_SCOPES,
      required: true,
      default: "student_personal",
    },
    processedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

learningDocumentSchema.index({
  institutionCode: 1,
  uploadedBy: 1,
  userRole: 1,
  createdAt: -1,
});
learningDocumentSchema.index({
  institutionCode: 1,
  visibility: 1,
  course: 1,
  academicYear: 1,
  semester: 1,
  section: 1,
  subject: 1,
  processingStatus: 1,
});
learningDocumentSchema.index({
  uploadedBy: 1,
  contentHash: 1,
  processingStatus: 1,
});
learningDocumentSchema.index({ sourceStudyMaterial: 1, visibility: 1 });
learningDocumentSchema.index({ processingStatus: 1, updatedAt: 1 });

module.exports =
  mongoose.models.LearningDocument ||
  mongoose.model("LearningDocument", learningDocumentSchema);

module.exports.PROCESSING_STATUSES = PROCESSING_STATUSES;
module.exports.FILE_TYPES = FILE_TYPES;
module.exports.VISIBILITIES = VISIBILITIES;
module.exports.ACCESS_SCOPES = ACCESS_SCOPES;
