
const mongoose = require("mongoose");

/*
 * Student Risk Assessment model for rule-based + AI-assisted early warning detection.
 * Supports low, moderate (legacy: medium), high, and insufficient_data classifications.
 */
const riskAssessmentSchema = new mongoose.Schema(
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
    institutionCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    riskLevel: {
      type: String,
      enum: ["low", "moderate", "medium", "high", "insufficient_data"],
      required: true,
    },
    riskScore: {
      type: Number,
      required: true,
      min: 0,
      max: 1,
    },
    dataStatus: {
      type: String,
      enum: ["available", "partial", "insufficient_data"],
      default: "available",
    },
    dataAvailability: {
      attendance: { type: Boolean, default: false },
      grades: { type: Boolean, default: false },
      assignments: { type: Boolean, default: false },
    },
    reasons: [
      {
        category: {
          type: String,
          enum: ["attendance", "grades", "assignments", "engagement", "other"],
          required: true,
        },
        description: {
          type: String,
          trim: true,
        },
        weight: {
          type: Number,
          min: 0,
          max: 1,
          default: 0.33,
        },
      },
    ],
    latestAttendancePercentage: {
      type: Number,
      min: 0,
      max: 100,
    },
    effectiveAttendancePercentage: {
      type: Number,
      min: 0,
      max: 100,
    },
    avgGrade: {
      type: Number,
      min: 0,
      max: 100,
    },
    assignmentCompletionRate: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },
    pendingAssignments: {
      type: Number,
      default: 0,
    },
    completedAssignments: {
      type: Number,
      default: 0,
    },
    assessmentCount: {
      type: Number,
      default: 0,
    },
    thresholdSnapshot: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    aiGenerated: {
      type: Boolean,
      default: false,
    },
    aiExplanation: {
      type: String,
      trim: true,
    },
    recommendations: [
      {
        priority: {
          type: String,
          enum: ["high", "medium", "low"],
        },
        action: {
          type: String,
          trim: true,
        },
        responsible: {
          type: String,
          enum: ["teacher", "parent", "student", "system"],
        },
      },
    ],
    assessedAt: {
      type: Date,
      default: Date.now,
    },
    nextAssessmentDate: {
      type: Date,
      default: () => new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
    },
  },
  {
    timestamps: true,
  }
);

riskAssessmentSchema.index(
  { student: 1 },
  { unique: true, partialFilterExpression: { deleted: { $ne: true } } }
);
riskAssessmentSchema.index({ institutionCode: 1, riskLevel: 1, assessedAt: -1 });
riskAssessmentSchema.index({ riskScore: -1 });

module.exports =
  mongoose.models.StudentRiskAssessment ||
  mongoose.model("StudentRiskAssessment", riskAssessmentSchema);
