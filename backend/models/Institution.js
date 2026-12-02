
const mongoose = require("mongoose");

const institutionSchema = new mongoose.Schema(
  {
    institutionCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },

    institutionName: {
      type: String,
      required: true,
      trim: true,
    },

    institutionType: {
      type: String,
      enum: [
        "Engineering College",
        "Degree College",
        "University",
        "School",
        "Other",
      ],
      default: "Engineering College",
    },

    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },

    phone: {
      type: String,
      trim: true,
      default: "",
    },

    address: {
      type: String,
      trim: true,
      default: "",
    },

    city: {
      type: String,
      trim: true,
      default: "",
    },

    state: {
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

module.exports = mongoose.model("Institution", institutionSchema);
