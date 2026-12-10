
const mongoose = require("mongoose");

const documentChunkSchema = new mongoose.Schema(
  {
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "LearningDocument",
      required: true,
    },
    chunkIndex: {
      type: Number,
      required: true,
      min: 0,
    },
    chunkText: {
      type: String,
      required: true,
    },
    tokenEstimate: {
      type: Number,
      required: true,
      min: 1,
    },
    pageNumber: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },
    pageRange: {
      start: { type: Number, required: true, min: 1, default: 1 },
      end: { type: Number, required: true, min: 1, default: 1 },
    },
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Subject",
      default: null,
    },
    subjectName: {
      type: String,
      trim: true,
      default: "",
    },
    institutionCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    visibility: {
      type: String,
      enum: ["private_student", "subject_students", "teacher_private"],
      required: true,
      default: "private_student",
    },
    accessScope: {
      type: String,
      enum: ["student_personal", "study_material"],
      required: true,
      default: "student_personal",
    },
    sourceStudyMaterialId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "StudyMaterial",
      default: null,
    },
    status: {
      type: String,
      enum: ["Ready"],
      default: "Ready",
    },
    contentHash: {
      type: String,
      required: true,
      trim: true,
    },
    embedding: {
      type: [Number],
      required: true,
    },
    embeddingModel: {
      type: String,
      required: true,
      trim: true,
    },
    embeddingDimensions: {
      type: Number,
      required: true,
      default: 768,
    },
    embeddingVersion: {
      type: String,
      required: true,
      default: "v1",
    },
  },
  {
    timestamps: true,
  }
);

documentChunkSchema.index({ documentId: 1, chunkIndex: 1 }, { unique: true });
documentChunkSchema.index({
  institutionCode: 1,
  ownerId: 1,
  visibility: 1,
  subjectId: 1,
  status: 1,
});
documentChunkSchema.index({ documentId: 1, pageNumber: 1 });

module.exports =
  mongoose.models.DocumentChunk ||
  mongoose.model("DocumentChunk", documentChunkSchema);