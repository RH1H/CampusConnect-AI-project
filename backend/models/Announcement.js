const mongoose = require("mongoose");

const announcementSchema = new mongoose.Schema(
  {
    teacher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Teacher",
      required: true,
    },
    institutionCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    date: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { timestamps: true }
);

announcementSchema.index({ teacher: 1, createdAt: -1 });

module.exports =
  mongoose.models.Announcement ||
  mongoose.model("Announcement", announcementSchema);