const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      refPath: "recipientModel",
      required: true,
    },
    recipientModel: {
      type: String,
      enum: ["Student", "Parent", "Teacher", "Admin"],
      required: true,
    },
    recipientRole: {
      type: String,
      enum: ["student", "parent", "teacher", "admin"],
      required: true,
    },
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      refPath: "senderModel",
      default: null,
    },
    senderModel: {
      type: String,
      enum: ["Teacher", "Parent", "System", "Admin"],
      default: null,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    message: {
      type: String,
      required: true,
    },
    type: {
      type: String,
      enum: [
        "attendance",
        "assignment",
        "result",
        "message",
        "meeting",
        "improvement_plan",
        "system",
        "announcement",
      ],
      required: true,
    },
    relatedStudent: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      default: null,
    },
    relatedAssignment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Assignment",
      default: null,
    },
    relatedMeeting: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Meeting",
      default: null,
    },
    relatedImprovementPlan: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ImprovementPlan",
      default: null,
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    readAt: {
      type: Date,
      default: null,
    },
    institutionCode: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
    },
    priority: {
      type: String,
      enum: ["low", "medium", "high"],
      default: "medium",
    },
  },
  {
    timestamps: true,
  }
);

notificationSchema.index({ recipient: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, type: 1 });
notificationSchema.index({ relatedStudent: 1, createdAt: -1 });

module.exports = mongoose.model("Notification", notificationSchema);