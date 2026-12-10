const mongoose = require("mongoose");

const flashcardItemSchema = new mongoose.Schema(
  {
    cardIndex: { type: Number, required: true, min: 0 },
    front: { type: String, required: true, trim: true, maxlength: 800 },
    back: { type: String, required: true, trim: true, maxlength: 1500 },
    hint: { type: String, trim: true, maxlength: 400, default: "" },
    sourceRef: {
      documentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "LearningDocument",
        default: null,
      },
      title: { type: String, trim: true, default: "" },
      pageNumber: { type: Number, min: 1, default: 1 },
      pageRange: {
        start: { type: Number, min: 1, default: 1 },
        end: { type: Number, min: 1, default: 1 },
      },
    },
    learned: { type: Boolean, default: false },
    learnedAt: { type: Date, default: null },
  },
  { _id: false }
);

const learningFlashcardSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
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
    subject: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Subject",
      default: null,
    },
    subjectName: {
      type: String,
      trim: true,
      default: "",
    },
    documentIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "LearningDocument",
      },
    ],
    language: {
      type: String,
      enum: ["English", "Telugu", "Hindi"],
      default: "English",
    },
    cards: {
      type: [flashcardItemSchema],
      required: true,
    },
    totalCards: { type: Number, required: true, min: 1 },
    learnedCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

learningFlashcardSchema.index({
  user: 1,
  userRole: 1,
  institutionCode: 1,
  createdAt: -1,
});

module.exports =
  mongoose.models.LearningFlashcard ||
  mongoose.model("LearningFlashcard", learningFlashcardSchema);