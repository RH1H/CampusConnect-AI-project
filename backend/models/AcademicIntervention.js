
const mongoose = require("mongoose");

const INTERVENTION_STATUSES = [
  "Open",
  "In Progress",
  "Improved",
  "Resolved",
];

const progressUpdateSchema = new mongoose.Schema(
  {
    note: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    statusAtUpdate: {
      type: String,
      enum: INTERVENTION_STATUSES,
      required: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    updatedByRole: {
      type: String,
      enum: ["teacher", "admin", "system"],
      default: "teacher",
    },
    updatedByName: {
      type: String,
      trim: true,
      default: "",
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const academicInterventionSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: true,
    },
    studentId: {
      type: String,
      required: true,
      trim: true,
    },
    teacher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Teacher",
      required: true,
    },
    teacherId: {
      type: String,
      required: true,
      trim: true,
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
      default: "General Academic Support",
    },
    identifiedConcern: {
      type: String,
      required: [true, "Identified academic concern is required."],
      trim: true,
      maxlength: 1000,
    },
    riskIndicators: {
      type: [String],
      default: [],
    },
    recommendedActions: {
      type: [String],
      default: [],
    },
    teacherNotes: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: "",
    },
    followUpDate: {
      type: Date,
      default: null,
    },
    progressUpdates: {
      type: [progressUpdateSchema],
      default: [],
    },
    status: {
      type: String,
      enum: INTERVENTION_STATUSES,
      default: "Open",
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

academicInterventionSchema.index({
  institutionCode: 1,
  student: 1,
  status: 1,
  createdAt: -1,
});
academicInterventionSchema.index({
  institutionCode: 1,
  teacher: 1,
  status: 1,
  followUpDate: 1,
});

const AcademicIntervention =
  mongoose.models.AcademicIntervention ||
  mongoose.model("AcademicIntervention", academicInterventionSchema);

module.exports = AcademicIntervention;
module.exports.INTERVENTION_STATUSES = INTERVENTION_STATUSES;