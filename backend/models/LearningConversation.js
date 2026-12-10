
const mongoose = require("mongoose");

const SUPPORTED_LANGUAGES = ["English", "Telugu", "Hindi"];

const citationSchema = new mongoose.Schema(
  {
    refId: { type: String, required: true, trim: true },
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "LearningDocument",
      required: true,
    },
    title: { type: String, required: true, trim: true },
    pageNumber: { type: Number, required: true, min: 1 },
    pageRange: {
      start: { type: Number, min: 1, default: 1 },
      end: { type: Number, min: 1, default: 1 },
    },
    chunkIndex: { type: Number, min: 0, default: 0 },
    score: { type: Number, min: 0, max: 1, default: 0 },
    snippet: { type: String, trim: true, maxlength: 400, default: "" },
  },
  { _id: false }
);

const learningMessageSchema = new mongoose.Schema(
  {
    role: {
      type: String,
      enum: ["user", "assistant"],
      required: true,
    },
    content: {
      type: String,
      required: true,
      trim: true,
      maxlength: 12000,
    },
    mode: {
      type: String,
      enum: ["qa", "summary", "explain", "quiz", "flashcards", "exam_prep"],
      default: "qa",
    },
    language: {
      type: String,
      enum: SUPPORTED_LANGUAGES,
      default: "English",
    },
    citations: {
      type: [citationSchema],
      default: [],
    },
    grounded: {
      type: Boolean,
      default: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const learningConversationSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      refPath: "userModel",
      required: true,
    },
    userModel: {
      type: String,
      enum: ["Student", "Teacher", "Admin"],
      required: true,
    },
    userRole: {
      type: String,
      enum: ["student", "teacher", "admin"],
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
      trim: true,
      maxlength: 160,
      default: "New Learning Session",
    },
    documentIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "LearningDocument",
      },
    ],
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Subject",
      default: null,
    },
    language: {
      type: String,
      enum: SUPPORTED_LANGUAGES,
      default: "English",
    },
    messages: {
      type: [learningMessageSchema],
      default: [],
    },
    lastMessageAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

learningConversationSchema.index({
  user: 1,
  userRole: 1,
  institutionCode: 1,
  lastMessageAt: -1,
});

module.exports =
  mongoose.models.LearningConversation ||
  mongoose.model("LearningConversation", learningConversationSchema);

module.exports.SUPPORTED_LANGUAGES = SUPPORTED_LANGUAGES;
