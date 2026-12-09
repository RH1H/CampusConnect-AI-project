
const mongoose = require("mongoose");

const analyticsSettingsSchema = new mongoose.Schema(
  {
    institutionCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      default: "GLOBAL",
    },
    attendanceThresholds: {
      lowRiskMin: {
        type: Number,
        min: 0,
        max: 100,
        default: 85,
      },
      moderateRiskMin: {
        type: Number,
        min: 0,
        max: 100,
        default: 75,
      },
    },
    marksThresholds: {
      lowRiskMin: {
        type: Number,
        min: 0,
        max: 100,
        default: 75,
      },
      moderateRiskMin: {
        type: Number,
        min: 0,
        max: 100,
        default: 50,
      },
    },
    assignmentThresholds: {
      lowRiskMin: {
        type: Number,
        min: 0,
        max: 100,
        default: 80,
      },
      moderateRiskMin: {
        type: Number,
        min: 0,
        max: 100,
        default: 60,
      },
    },
    earlyWarningRules: {
      repeatedMissedAssignmentsThreshold: {
        type: Number,
        min: 1,
        max: 50,
        default: 2,
      },
      performanceDeclineDelta: {
        type: Number,
        min: 1,
        max: 100,
        default: 15,
      },
      considerApprovedLeaveInAttendance: {
        type: Boolean,
        default: true,
      },
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      default: null,
    },
  },
  { timestamps: true }
);

analyticsSettingsSchema.pre("validate", function () {
  if (
    this.attendanceThresholds.moderateRiskMin >=
    this.attendanceThresholds.lowRiskMin
  ) {
    this.invalidate(
      "attendanceThresholds.moderateRiskMin",
      "Attendance moderate risk minimum must be lower than low risk minimum."
    );
  }
  if (this.marksThresholds.moderateRiskMin >= this.marksThresholds.lowRiskMin) {
    this.invalidate(
      "marksThresholds.moderateRiskMin",
      "Academic marks moderate risk minimum must be lower than low risk minimum."
    );
  }
  if (
    this.assignmentThresholds.moderateRiskMin >=
    this.assignmentThresholds.lowRiskMin
  ) {
    this.invalidate(
      "assignmentThresholds.moderateRiskMin",
      "Assignment completion moderate risk minimum must be lower than low risk minimum."
    );
  }
});

module.exports =
  mongoose.models.AnalyticsSettings ||
  mongoose.model("AnalyticsSettings", analyticsSettingsSchema);
