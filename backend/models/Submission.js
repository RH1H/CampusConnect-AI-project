const mongoose = require("mongoose");

const submissionSchema = new mongoose.Schema(
  {
    assignment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Assignment",
      required: true,
    },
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
    submittedFile: {
      type: String,
      default: null,
    },
    attachmentFileKey: {
      type: String,
      default: "",
      trim: true,
    },
    attachmentOriginalName: {
      type: String,
      default: "",
      trim: true,
    },
    attachmentMimeType: {
      type: String,
      default: "",
      trim: true,
    },
    attachmentSize: {
      type: Number,
      default: 0,
      min: 0,
    },
    submissionText: {
      type: String,
      default: "",
    },
    submittedAt: {
      type: Date,
      default: Date.now,
    },
    lateSubmission: {
      type: Boolean,
      default: false,
    },
    resubmissionCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: ["Submitted", "Reviewed", "Late"],
      default: "Submitted",
    },
    teacherRemarks: {
      type: String,
      default: "",
    },
    feedback: {
      type: String,
      default: "",
    },
    remarks: {
      type: String,
      default: "",
    },
    marks: {
      type: Number,
      min: 0,
      default: null,
    },
    maxMarks: {
      type: Number,
      min: 1,
      default: null,
    },
    grade: {
      type: String,
      default: null,
    },
    evaluatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Teacher",
      default: null,
    },
    evaluatedByName: {
      type: String,
      default: "",
      trim: true,
    },
    evaluatedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

submissionSchema.index({ assignment: 1, student: 1 }, { unique: true });
submissionSchema.index({ assignment: 1, status: 1 });
submissionSchema.index({ student: 1, submittedAt: -1 });

module.exports =
  mongoose.models.Submission ||
  mongoose.model("Submission", submissionSchema);