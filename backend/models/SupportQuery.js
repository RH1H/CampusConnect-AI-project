const mongoose = require("mongoose");

const QUERY_CATEGORIES = [
  "Attendance",
  "Assignments",
  "Examination Results",
  "Timetable",
  "Notifications",
  "Account & Login",
  "Portal Navigation",
  "General Academic",
  "Other",
];

const QUERY_PRIORITIES = ["Low", "Medium", "High", "Urgent"];
const QUERY_STATUSES = ["Pending", "In Progress", "Resolved", "Closed"];

const supportQuerySchema = new mongoose.Schema(
  {
    queryId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    createdBy: {
      user: {
        type: mongoose.Schema.Types.ObjectId,
        refPath: "createdBy.userModel",
        required: true,
      },
      userModel: {
        type: String,
        enum: ["Student", "Teacher", "Parent"],
        required: true,
      },
      userCode: {
        type: String,
        trim: true,
        default: "",
      },
      name: {
        type: String,
        required: true,
        trim: true,
      },
      email: {
        type: String,
        trim: true,
        lowercase: true,
        default: "",
      },
      role: {
        type: String,
        enum: ["student", "teacher", "parent"],
        required: true,
      },
    },
    institutionCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    category: {
      type: String,
      enum: QUERY_CATEGORIES,
      required: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    priority: {
      type: String,
      enum: QUERY_PRIORITIES,
      default: "Medium",
    },
    status: {
      type: String,
      enum: QUERY_STATUSES,
      default: "Pending",
    },
    assignedTeacher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Teacher",
      default: null,
    },
    adminResponse: {
      type: String,
      trim: true,
      default: "",
      maxlength: 2000,
    },
    respondedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      default: null,
    },
    respondedAt: {
      type: Date,
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

supportQuerySchema.index({ "createdBy.user": 1, createdAt: -1 });
supportQuerySchema.index({ institutionCode: 1, status: 1, createdAt: -1 });
supportQuerySchema.index({ assignedTeacher: 1, status: 1 });

const SupportQuery =
  mongoose.models.SupportQuery ||
  mongoose.model("SupportQuery", supportQuerySchema);

module.exports = SupportQuery;
module.exports.QUERY_CATEGORIES = QUERY_CATEGORIES;
module.exports.QUERY_PRIORITIES = QUERY_PRIORITIES;
module.exports.QUERY_STATUSES = QUERY_STATUSES;