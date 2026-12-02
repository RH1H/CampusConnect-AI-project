const mongoose = require("mongoose");

/*
 * Student Risk Assessment model for AI-powered risk detection.
 * Identifies students who may need academic intervention based on
 * attendance patterns, academic performance, and assignment completion.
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
      enum: ["low", "medium", "high"],
      required: true,
    },
    riskScore: {
      type: Number,
      required: true,
      min: 0,
      max: 1,
    },
    reasons: [{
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
    }],
    latestAttendancePercentage: {
      type: Number,
      min: 0,
      max: 100,
    },
    avgGrade: {
      type: Number,
      min: 0,
      max: 100,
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
    aiGenerated: {
      type: Boolean,
      default: true,
    },
    aiExplanation: {
      type: String,
      trim: true,
    },
    recommendations: [{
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
    }],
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

riskAssessmentSchema.index({ student: 1 }, { unique: true, partialFilterExpression: { deleted: { $ne: true } } });
riskAssessmentSchema.index({ institutionCode: 1, riskLevel: 1, assessedAt: -1 });
riskAssessmentSchema.index({ riskScore: -1 });

module.exports = mongoose.model("StudentRiskAssessment", riskAssessmentSchema);