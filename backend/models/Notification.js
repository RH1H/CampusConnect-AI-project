const mongoose = require("mongoose");

// ==========================================
// DELIVERY METADATA SCHEMA
// ==========================================

const deliveryMetaSchema = new mongoose.Schema(
  {
    attendanceDate: {
      type: String,
      default: "",
    },
    subject: {
      type: String,
      default: "",
    },
    course: {
      type: String,
      default: "",
    },
    section: {
      type: String,
      default: "",
    },
    teacherAssignmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TeacherAssignment",
      default: null,
    },
    institutionName: {
      type: String,
      default: "",
    },
    remarks: {
      type: String,
      default: "",
    },
    provider: {
      type: String,
      default: "",
    },
    providerMessageId: {
      type: String,
      default: "",
    },
    providerStatus: {
      type: String,
      default: "",
    },
    providerErrorCode: {
      type: String,
      default: "",
    },
    attempts: {
      type: Number,
      default: 0,
    },
    lastAttemptAt: {
      type: Date,
      default: null,
    },
    acceptedAt: {
      type: Date,
      default: null,
    },
    sentAt: {
      type: Date,
      default: null,
    },
    deliveredAt: {
      type: Date,
      default: null,
    },
    errorReason: {
      type: String,
      default: "",
    },
    skippedReason: {
      type: String,
      default: "",
    },
  },
  { _id: false }
);

// ==========================================
// NOTIFICATION SCHEMA
// ==========================================

const notificationSchema = new mongoose.Schema(
  {
    // ======================================
    // RECIPIENT DETAILS
    // ======================================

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

    // ======================================
    // SENDER DETAILS
    // ======================================

    sender: {
      type: mongoose.Schema.Types.ObjectId,
      refPath: "senderModel",
      default: null,
    },
    senderModel: {
      type: String,
      enum: ["Teacher", "Parent", "Student", "System", "Admin"],
      default: null,
    },

    // ======================================
    // NOTIFICATION CONTENT
    // ======================================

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
        "study_material",
        "exam",
        "academic_event",
        "leave",
      ],
      required: true,
    },

    // ======================================
    // NOTIFICATION CHANNEL AND DELIVERY
    // ======================================

    channel: {
      type: String,
      enum: ["in_app", "email", "sms"],
      default: "in_app",
    },
    deliveryStatus: {
      type: String,
      enum: [
        "pending",
        "accepted",
        "sent",
        "delivered",
        "failed",
        "skipped",
      ],
      default: "sent",
    },
    dedupeKey: {
      type: String,
      trim: true,
      default: null,
      set: (value) => {
        if (value === null || value === undefined) {
          return null;
        }
        return value.trim() || null;
      },
    },
    deliveryMeta: {
      type: deliveryMetaSchema,
      default: () => ({}),
    },

    // ======================================
    // RELATED DOCUMENT REFERENCES
    // ======================================

    relatedStudent: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      default: null,
    },
    relatedAttendance: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Attendance",
      default: null,
    },
    relatedAssignment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Assignment",
      default: null,
    },
    relatedStudyMaterial: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "StudyMaterial",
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

    // Examination reference (Phase 2)
    relatedExam: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ExamSchedule",
      default: null,
    },

    // Academic event reference (Phase 2)
    relatedEvent: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AcademicEvent",
      default: null,
    },

    // Leave request reference (Phase 3)
    relatedLeave: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "LeaveRequest",
      default: null,
    },

    // ======================================
    // NAVIGATION AND READ STATUS
    // ======================================

    link: {
      type: String,
      trim: true,
      default: "",
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    readAt: {
      type: Date,
      default: null,
    },

    // ======================================
    // INSTITUTION AND PRIORITY
    // ======================================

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

// ==========================================
// DATABASE INDEXES
// ==========================================

notificationSchema.index({
  recipient: 1,
  isRead: 1,
  createdAt: -1,
});

notificationSchema.index({
  recipient: 1,
  type: 1,
});

notificationSchema.index({
  relatedStudent: 1,
  createdAt: -1,
});

notificationSchema.index({
  relatedStudyMaterial: 1,
});

notificationSchema.index({
  relatedExam: 1,
});

notificationSchema.index({
  relatedEvent: 1,
});

notificationSchema.index({
  relatedLeave: 1,
});

notificationSchema.index({
  deliveryStatus: 1,
  channel: 1,
  type: 1,
});

notificationSchema.index({
  "deliveryMeta.providerMessageId": 1,
});

// Prevent duplicate notifications
notificationSchema.index(
  { dedupeKey: 1 },
  {
    unique: true,
    partialFilterExpression: {
      dedupeKey: { $type: "string" },
    },
  }
);

// ==========================================
// EXPORT MODEL
// ==========================================

module.exports =
  mongoose.models.Notification ||
  mongoose.model("Notification", notificationSchema);