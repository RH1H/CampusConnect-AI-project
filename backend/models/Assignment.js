const mongoose = require("mongoose");

const assignmentSchema = new mongoose.Schema(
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
    teacherAssignment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TeacherAssignment",
      default: null,
    },
    institutionCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: "",
    },
    instructions: {
      type: String,
      trim: true,
      default: "",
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
    maxMarks: {
      type: Number,
      required: true,
      min: 1,
      default: 100,
    },
    submissionDeadline: {
      type: Date,
      required: true,
    },
    allowResubmission: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: ["Active", "Inactive", "Archived"],
      default: "Active",
    },
  },
  {
    timestamps: true,
  }
);

assignmentSchema.index({
  teacher: 1,
  subject: 1,
  title: 1,
  academicYear: 1,
  semester: 1,
  section: 1,
});

module.exports =
  mongoose.models.Assignment ||
  mongoose.model("Assignment", assignmentSchema);