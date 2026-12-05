const mongoose = require("mongoose");

const EVENT_CATEGORIES = [
  "Holiday",
  "Internal Examination",
  "Semester Examination",
  "Academic Event",
  "Assignment Deadline",
  "Workshop",
  "Seminar",
  "General Event",
];

const TARGET_AUDIENCES = ["All", "Students", "Teachers", "Parents", "Class"];

const academicEventSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Event title is required."],
      trim: true,
      maxlength: [200, "Title cannot exceed 200 characters."],
    },
    description: {
      type: String,
      trim: true,
      default: "",
    },
    category: {
      type: String,
      required: [true, "Event category is required."],
      enum: {
        values: EVENT_CATEGORIES,
        message: "Invalid event category.",
      },
    },
    institutionCode: {
      type: String,
      required: [true, "Institution code is required."],
      trim: true,
      uppercase: true,
    },
    // Cohort scoping (Optional: if empty/null, applies institution-wide)
    course: {
      type: String,
      trim: true,
      default: "",
    },
    department: {
      type: String,
      trim: true,
      default: "",
    },
    academicYear: {
      type: String,
      trim: true,
      default: "",
    },
    semester: {
      type: String,
      trim: true,
      default: "",
    },
    section: {
      type: String,
      trim: true,
      default: "",
    },
    startDate: {
      type: Date,
      required: [true, "Event start date and time is required."],
    },
    endDate: {
      type: Date,
      required: [true, "Event end date and time is required."],
      validate: {
        validator: function (val) {
          return val >= this.startDate;
        },
        message: "End date must be greater than or equal to start date.",
      },
    },
    allDay: {
      type: Boolean,
      default: false,
    },
    venue: {
      type: String,
      trim: true,
      default: "Campus / Virtual",
    },
    targetAudience: {
      type: String,
      enum: TARGET_AUDIENCES,
      default: "All",
    },
    status: {
      type: String,
      enum: ["Draft", "Published", "Cancelled"],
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

// Indexes for high-performance monthly and role filtering
academicEventSchema.index({ institutionCode: 1, startDate: 1, endDate: 1, status: 1 });
academicEventSchema.index({
  institutionCode: 1,
  course: 1,
  academicYear: 1,
  semester: 1,
  section: 1,
  status: 1,
});
academicEventSchema.index({ category: 1, status: 1 });

module.exports =
  mongoose.models.AcademicEvent ||
  mongoose.model("AcademicEvent", academicEventSchema);

module.exports.EVENT_CATEGORIES = EVENT_CATEGORIES;
module.exports.TARGET_AUDIENCES = TARGET_AUDIENCES;