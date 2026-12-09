
const mongoose = require("mongoose");

const studentPerformanceSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: true,
      unique: true,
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
    attendanceSummary: {
      rawPercentage: { type: Number, default: 0 },
      effectivePercentage: { type: Number, default: 0 },
      totalSessions: { type: Number, default: 0 },
      presentCount: { type: Number, default: 0 },
      lateCount: { type: Number, default: 0 },
      absentCount: { type: Number, default: 0 },
      excusedByLeaveCount: { type: Number, default: 0 },
      hasData: { type: Boolean, default: false },
    },
    academicSummary: {
      averagePercentage: { type: Number, default: 0 },
      totalEvaluations: { type: Number, default: 0 },
      examResultsCount: { type: Number, default: 0 },
      assignmentResultsCount: { type: Number, default: 0 },
      improvementTrend: { type: String, default: "insufficient_data" },
      improvementDelta: { type: Number, default: 0 },
      hasData: { type: Boolean, default: false },
    },
    assignmentSummary: {
      totalEligible: { type: Number, default: 0 },
      submitted: { type: Number, default: 0 },
      pending: { type: Number, default: 0 },
      overduePending: { type: Number, default: 0 },
      lateSubmissions: { type: Number, default: 0 },
      completionRate: { type: Number, default: 0 },
      averageGradePercentage: { type: Number, default: 0 },
      hasData: { type: Boolean, default: false },
    },
    leaveSummary: {
      approvedCount: { type: Number, default: 0 },
      pendingCount: { type: Number, default: 0 },
      approvedDays: { type: Number, default: 0 },
    },
    riskSnapshot: {
      riskLevel: { type: String, default: "insufficient_data" },
      riskScore: { type: Number, default: 0 },
      reasons: { type: [String], default: [] },
    },
    latestAiRecommendations: {
      source: { type: String, default: "" },
      generatedAt: { type: Date, default: null },
      payload: { type: mongoose.Schema.Types.Mixed, default: null },
    },
    calculatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

studentPerformanceSchema.index({ institutionCode: 1, calculatedAt: -1 });
studentPerformanceSchema.index({ institutionCode: 1, "riskSnapshot.riskLevel": 1 });

module.exports =
  mongoose.models.StudentPerformance ||
  mongoose.model("StudentPerformance", studentPerformanceSchema);
