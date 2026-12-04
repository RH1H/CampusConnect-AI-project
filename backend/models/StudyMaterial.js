const crypto = require("crypto");
const mongoose = require("mongoose");

const MATERIAL_TYPES = [
  "Lecture Notes",
  "Lab Manuals",
  "Syllabus",
  "Previous Question Papers",
  "Reference Books",
  "Presentations",
  "Reference Links",
  "Other Resources",
];

const MATERIAL_STATUSES = ["Active", "Archived"];

const isValidHttpUrl = (value) => {
  if (!value || typeof value !== "string") return false;
  try {
    const parsed = new URL(value.trim());
    return (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      Boolean(parsed.hostname)
    );
  } catch {
    return false;
  }
};

const generateMaterialId = () =>
  `MAT-${Date.now().toString(36).toUpperCase()}-${crypto
    .randomBytes(3)
    .toString("hex")
    .toUpperCase()}`;

const studyMaterialSchema = new mongoose.Schema(
  {
    materialId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      default: generateMaterialId,
    },
    institutionCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    teacherAssignment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TeacherAssignment",
      required: true,
    },
    teacher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Teacher",
      required: true,
    },
    course: {
      type: String,
      required: true,
      trim: true,
    },
    department: {
      type: String,
      required: true,
      trim: true,
    },
    academicYear: {
      type: String,
      required: true,
      trim: true,
    },
    semester: {
      type: String,
      required: true,
      trim: true,
    },
    section: {
      type: String,
      required: true,
      trim: true,
    },
    subject: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Subject",
      required: true,
    },
    // Derived from the verified Subject document for display and search only (never for auth).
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
    title: {
      type: String,
      required: [true, "Material title is required."],
      trim: true,
      minlength: [2, "Title must be at least 2 characters long."],
      maxlength: [200, "Title cannot exceed 200 characters."],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [2000, "Description cannot exceed 2000 characters."],
      default: "",
    },
    materialType: {
      type: String,
      required: [true, "Material type is required."],
      enum: {
        values: MATERIAL_TYPES,
        message: "Invalid study material type.",
      },
    },
    // Stores the internal private file key/path (never exposed via express.static).
    fileUrl: {
      type: String,
      trim: true,
      default: "",
    },
    originalFileName: {
      type: String,
      trim: true,
      default: "",
    },
    fileSize: {
      type: Number,
      min: 0,
      default: 0,
    },
    mimeType: {
      type: String,
      trim: true,
      default: "",
    },
    externalLink: {
      type: String,
      trim: true,
      default: "",
      validate: {
        validator: (value) => !value || isValidHttpUrl(value),
        message: "External link must be a valid HTTP or HTTPS URL.",
      },
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Teacher",
      required: true,
    },
    downloadCount: {
      type: Number,
      min: 0,
      default: 0,
    },
    status: {
      type: String,
      enum: MATERIAL_STATUSES,
      default: "Active",
    },
  },
  {
    timestamps: true,
  }
);

// Ensure every material has either an uploaded file or a valid external link,
// and Reference Links always provide a valid externalLink.
studyMaterialSchema.pre("validate", function () {
  const hasFile = Boolean(this.fileUrl && this.originalFileName);
  const hasLink = Boolean(this.externalLink);

  if (this.materialType === "Reference Links" && !hasLink) {
    this.invalidate(
      "externalLink",
      "A valid HTTP/HTTPS external link is required for Reference Links."
    );
  }

  if (!hasFile && !hasLink) {
    this.invalidate(
      "fileUrl",
      "Either an uploaded study material file or an external link is required."
    );
  }
});

// Student discovery & access index (cross-department: excludes department intentionally)
studyMaterialSchema.index({
  institutionCode: 1,
  course: 1,
  academicYear: 1,
  semester: 1,
  section: 1,
  subject: 1,
  status: 1,
  createdAt: -1,
});

// Teacher dashboard management & statistics index
studyMaterialSchema.index({
  teacher: 1,
  institutionCode: 1,
  status: 1,
  createdAt: -1,
});

// TeacherAssignment & Subject filtering indexes
studyMaterialSchema.index({ teacherAssignment: 1, status: 1 });
studyMaterialSchema.index({ institutionCode: 1, subject: 1, materialType: 1, status: 1 });

// Text search index
studyMaterialSchema.index({
  title: "text",
  description: "text",
  subjectName: "text",
});

module.exports =
  mongoose.models.StudyMaterial ||
  mongoose.model("StudyMaterial", studyMaterialSchema);

module.exports.MATERIAL_TYPES = MATERIAL_TYPES;
module.exports.MATERIAL_STATUSES = MATERIAL_STATUSES;
module.exports.isValidHttpUrl = isValidHttpUrl;