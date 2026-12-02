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
    submissionText: {
      type: String,
      default: "",
    },
    submittedAt: {
      type: Date,
    },
    lateSubmission: {
      type: Boolean,
      default: false,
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
    marks: {
      type: Number,
      min: 0,
      default: null,
    },
    grade: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

submissionSchema.index({ assignment: 1, student: 1 }, { unique: true });

module.exports = mongoose.model("Submission", submissionSchema);