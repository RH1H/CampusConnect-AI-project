const mongoose = require("mongoose");

const subjectSchema = new mongoose.Schema(
  {
    institutionCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },

    name: {
      type: String,
      required: true,
      trim: true,
    },

    code: {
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

    subjectType: {
      type: String,
      enum: ["Core", "Lab", "Elective"],
      default: "Core",
    },

    credits: {
      type: Number,
      required: true,
      min: 0,
      default: 3,
    },

    description: {
      type: String,
      trim: true,
      default: "",
    },

    status: {
      type: String,
      enum: ["Active", "Inactive"],
      default: "Active",
    },
  },
  {
    timestamps: true,
  }
);

// Subject code must be unique within an institution.
subjectSchema.index(
  { institutionCode: 1, code: 1 },
  { unique: true }
);

module.exports = mongoose.model("Subject", subjectSchema);