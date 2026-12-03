const mongoose = require("mongoose");

const chatMessageSchema = new mongoose.Schema(
  {
    sender: {
      type: String,
      enum: ["user", "bot"],
      required: true,
    },
    text: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    intent: {
      type: String,
      default: "general",
      trim: true,
    },
    source: {
      type: String,
      enum: ["database", "faq", "gemini", "fallback", "system"],
      default: "system",
    },
    suggestRaiseQuery: {
      type: Boolean,
      default: false,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const chatHistorySchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      refPath: "userModel",
      required: true,
    },
    userModel: {
      type: String,
      enum: ["Student", "Teacher", "Parent"],
      required: true,
    },
    role: {
      type: String,
      enum: ["student", "teacher", "parent"],
      required: true,
    },
    institutionCode: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
    },
    messages: {
      type: [chatMessageSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

chatHistorySchema.index({ user: 1, role: 1 }, { unique: true });
// Automatically remove stale chat sessions after 14 days of inactivity
chatHistorySchema.index({ updatedAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 14 });

module.exports =
  mongoose.models.ChatHistory ||
  mongoose.model("ChatHistory", chatHistorySchema);