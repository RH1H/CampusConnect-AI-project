const mongoose = require("mongoose");

const meetingSchema = new mongoose.Schema(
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
    parent: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Parent",
      required: true,
    },
    parentId: {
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
    meetingDate: {
      type: Date,
      required: true,
    },
    meetingTime: {
      type: String,
      trim: true,
    },
    duration: {
      type: Number,
      default: 30,
    },
    location: {
      type: String,
      trim: true,
      default: "School Counseling Room",
    },
    purpose: {
      type: String,
      enum: ["academic_progress", "behavior_issues", "career_guidance", "parent_communication", "other"],
      required: true,
    },
    additionalNotes: {
      type: String,
      default: "",
    },
    aiGeneratedSummary: {
      type: String,
      default: "",
    },
    agreedActions: {
      type: String,
      default: "",
    },
    followUpDate: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ["requested", "confirmed", "completed", "cancelled", "rescheduled"],
      default: "requested",
    },
    requestedBy: {
      type: String,
      enum: ["teacher", "parent"],
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

meetingSchema.index({ student: 1, institutionCode: 1 });
meetingSchema.index({ status: 1, meetingDate: 1 });

module.exports = mongoose.model("Meeting", meetingSchema);