const crypto = require("crypto");
const mongoose = require("mongoose");

const LEAVE_TYPES = [
  "Medical",
  "Personal",
  "Family Emergency",
  "Other",
];

const LEAVE_STATUSES = [
  "Pending",
  "Approved",
  "Rejected",
  "Cancelled",
];

const generateLeaveId = () => {
  const datePart = new Date()
    .toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
    .replace(/-/g, "");
  const randomPart = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `LEV-${datePart}-${randomPart}`;
};

const supportingDocumentSchema = new mongoose.Schema(
  {
    fileKey: {
      type: String,
      trim: true,
      default: "",
    },
    originalFileName: {
      type: String,
      trim: true,
      default: "",
    },
    mimeType: {
      type: String,
      trim: true,
      default: "",
    },
    fileSize: {
      type: Number,
      min: 0,
      default: 0,
    },
  },
  { _id: false }
);

const auditTrailEntrySchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: ["Submitted", "Approved", "Rejected", "Cancelled"],
      required: true,
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      refPath: "auditTrail.actorModel",
      required: true,
    },
    actorModel: {
      type: String,
      enum: ["Student", "Parent", "Teacher", "Admin"],
      required: true,
    },
    actorRole: {
      type: String,
      enum: ["student", "parent", "teacher", "admin"],
      required: true,
    },
    actorName: {
      type: String,
      trim: true,
      default: "",
    },
    previousStatus: {
      type: String,
      default: "",
    },
    newStatus: {
      type: String,
      enum: LEAVE_STATUSES,
      required: true,
    },
    remarks: {
      type: String,
      trim: true,
      default: "",
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const leaveRequestSchema = new mongoose.Schema(
  {
    leaveId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      default: generateLeaveId,
    },

    // ======================================
    // STUDENT & INSTITUTION SNAPSHOT
    // ======================================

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
    studentName: {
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

    // ======================================
    // APPLICANT METADATA
    // ======================================

    appliedByRole: {
      type: String,
      enum: ["student", "parent"],
      required: true,
    },
    appliedByParent: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Parent",
      default: null,
    },
    appliedByName: {
      type: String,
      trim: true,
      default: "",
    },

    // ======================================
    // LEAVE DETAILS
    // ======================================

    leaveType: {
      type: String,
      enum: {
        values: LEAVE_TYPES,
        message: "Invalid leave type.",
      },
      required: [true, "Leave type is required."],
    },
    startDate: {
      type: Date,
      required: [true, "Start date is required."],
    },
    endDate: {
      type: Date,
      required: [true, "End date is required."],
    },
    // IST YYYY-MM-DD keys for timezone-safe attendance & overlap matching
    startDateKey: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    endDateKey: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    totalDays: {
      type: Number,
      required: true,
      min: 1,
    },
    reason: {
      type: String,
      required: [true, "Leave reason is required."],
      trim: true,
      minlength: [5, "Leave reason must be at least 5 characters."],
      maxlength: [1000, "Leave reason cannot exceed 1000 characters."],
    },
    supportingDocument: {
      type: supportingDocumentSchema,
      default: () => ({}),
    },

    // ======================================
    // REVIEW & STATUS
    // ======================================

    status: {
      type: String,
      enum: LEAVE_STATUSES,
      default: "Pending",
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Teacher",
      default: null,
    },
    reviewedByTeacherId: {
      type: String,
      trim: true,
      default: "",
    },
    reviewedByName: {
      type: String,
      trim: true,
      default: "",
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    teacherRemarks: {
      type: String,
      trim: true,
      maxlength: [500, "Teacher remarks cannot exceed 500 characters."],
      default: "",
    },
    cancelledByRole: {
      type: String,
      enum: ["", "student", "parent"],
      default: "",
    },
    cancelledAt: {
      type: Date,
      default: null,
    },

    // ======================================
    // AUDIT TRAIL
    // ======================================

    auditTrail: {
      type: [auditTrailEntrySchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

leaveRequestSchema.pre("validate", function () {
  if (this.startDate && this.endDate && this.endDate < this.startDate) {
    this.invalidate("endDate", "End date must be on or after start date.");
  }

  if (this.status === "Rejected" && !String(this.teacherRemarks || "").trim()) {
    this.invalidate(
      "teacherRemarks",
      "Rejection remarks are mandatory when rejecting a leave request."
    );
  }
});

leaveRequestSchema.index({ student: 1, status: 1, startDateKey: 1, endDateKey: 1 });
leaveRequestSchema.index({
  institutionCode: 1,
  course: 1,
  academicYear: 1,
  semester: 1,
  section: 1,
  status: 1,
});
leaveRequestSchema.index({ institutionCode: 1, createdAt: -1 });
leaveRequestSchema.index({ reviewedBy: 1, reviewedAt: -1 });

const LeaveRequest =
  mongoose.models.LeaveRequest ||
  mongoose.model("LeaveRequest", leaveRequestSchema);

module.exports = LeaveRequest;
module.exports.LEAVE_TYPES = LEAVE_TYPES;
module.exports.LEAVE_STATUSES = LEAVE_STATUSES;