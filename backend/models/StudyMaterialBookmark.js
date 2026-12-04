const mongoose = require("mongoose");

const studyMaterialBookmarkSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: true,
    },
    material: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "StudyMaterial",
      required: true,
    },
    institutionCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
  },
  {
    timestamps: true,
  }
);

// Prevent duplicate bookmarks per student and material (supports atomic upsert/create)
studyMaterialBookmarkSchema.index(
  { student: 1, material: 1 },
  { unique: true }
);

// Fast retrieval of a student's bookmarked materials sorted by latest
studyMaterialBookmarkSchema.index({ student: 1, createdAt: -1 });

// Fast cleanup when a study material is deleted
studyMaterialBookmarkSchema.index({ material: 1 });

module.exports =
  mongoose.models.StudyMaterialBookmark ||
  mongoose.model("StudyMaterialBookmark", studyMaterialBookmarkSchema);