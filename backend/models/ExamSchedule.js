const mongoose = require("mongoose");

const EXAM_TYPES = [
  "Internal Examination 1",
  "Internal Examination 2",
  "Semester Examination",
  "Lab Practical Examination",
  "Supplementary Examination",
  "Class Test / Quiz",
];

const examScheduleSchema = new mongoose.Schema(
  {
    examName: {
      type: String,
      required: [true, "Examination name is required."],
      trim: true,
    },
    examType: {
      type: String,
      required: [true, "Examination type is required."],
      enum: {
        values: EXAM_TYPES,
        message: "Invalid examination type.",
      },
    },
    subject: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Subject",
      required: [true, "Subject reference is required."],
    },
    subjectName: {
      type: String,
      required: true,
      trim: true,
    },
    subjectCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    institutionCode: {
      type: String,
      required: [true, "Institution code is required."],
      trim: true,
      uppercase: true,
    },
    course: {
      type: String,
      required: [true, "Course is required."],
      trim: true,
    },
    department: {
      type: String,
      trim: true,
      default: "",
    },
    academicYear: {
      type: String,
      required: [true, "Academic Year is required."],
      trim: true,
    },
    semester: {
      type: String,
      required: [true, "Semester is required."],
      trim: true,
    },
    section: {
      type: String,
      required: [true, "Section is required."],
      trim: true,
    },
    examDate: {
      type: Date,
      required: [true, "Exam date is required."],
    },
    startTime: {
      type: String, // HH:mm (24-hour format)
      required: [true, "Start time is required (HH:mm)."],
      match: [/^([01]\d|2[0-3]):([0-5]\d)$/, "Start time must be in HH:mm 24-hr format."],
    },
    endTime: {
      type: String, // HH:mm (24-hour format)
      required: [true, "End time is required (HH:mm)."],
      match: [/^([01]\d|2[0-3]):([0-5]\d)$/, "End time must be in HH:mm 24-hr format."],
    },
    examHall: {
      type: String,
      required: [true, "Exam hall / venue is required."],
      trim: true,
    },
    maxMarks: {
      type: Number,
      required: true,
      min: 1,
      default: 100,
    },
    instructions: {
      type: String,
      trim: true,
      default: "Carry your student ID card. Electronic devices are strictly prohibited in the exam hall.",
    },
    status: {
      type: String,
      enum: ["Draft", "Scheduled", "Published", "Completed", "Cancelled"],
      default: "Published",
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      required: true,
    },
  },
  { timestamps: true }
);

// Compound index for overlap checking and student cohort exam retrieval
examScheduleSchema.index({
  institutionCode: 1,
  course: 1,
  academicYear: 1,
  semester: 1,
  section: 1,
  examDate: 1,
  status: 1,
});

examScheduleSchema.index({
  institutionCode: 1,
  subject: 1,
  examDate: 1,
});

module.exports =
  mongoose.models.ExamSchedule ||
  mongoose.model("ExamSchedule", examScheduleSchema);

module.exports.EXAM_TYPES = EXAM_TYPES;