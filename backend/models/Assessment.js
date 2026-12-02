const mongoose = require("mongoose");

const assessmentSchema = new mongoose.Schema(
  {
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
    subject: {
      type: String,
      required: true,
      trim: true,
    },
    assessmentType: {
      type: String,
      enum: ["Class Test", "Quiz", "Midterm", "Final", "Project", "Assignment", "Other"],
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    totalMarks: {
      type: Number,
      required: true,
      min: 1,
    },
    passMarks: {
      type: Number,
      default: 40,
    },
    assessmentDate: {
      type: Date,
      required: true,
    },
    notes: {
      type: String,
      default: "",
    },
    status: {
      type: String,
      enum: ["Planned", "Conducted", "Archived"],
      default: "Planned",
    },
  },
  {
    timestamps: true,
  }
);

assessmentSchema.index({ teacher: 1, subject: 1, assessmentDate: -1 });

module.exports = mongoose.model("Assessment", assessmentSchema);