
const mongoose = require("mongoose");

const learningUsageSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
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
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Subject",
      default: null,
    },
    dateKey: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    aiRequestsCount: { type: Number, default: 0, min: 0 },
    embeddingCallsCount: { type: Number, default: 0, min: 0 },
    embeddedChunksCount: { type: Number, default: 0, min: 0 },
    quizGeneratedCount: { type: Number, default: 0, min: 0 },
    estimatedTokensUsed: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

learningUsageSchema.index(
  { user: 1, userRole: 1, dateKey: 1 },
  { unique: true }
);
learningUsageSchema.index({ institutionCode: 1, dateKey: -1 });
learningUsageSchema.index({ subjectId: 1, dateKey: -1 });

const LearningUsage =
  mongoose.models.LearningUsage ||
  mongoose.model("LearningUsage", learningUsageSchema);

const getTodayKey = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

const trackLearningUsage = async ({
  userId,
  userRole,
  institutionCode,
  subjectId = null,
  aiRequests = 0,
  embeddingCalls = 0,
  embeddedChunks = 0,
  quizGenerated = 0,
  estimatedTokens = 0,
}) => {
  if (!userId || !userRole || !institutionCode) return;
  try {
    await LearningUsage.findOneAndUpdate(
      {
        user: userId,
        userRole,
        dateKey: getTodayKey(),
      },
      {
        $setOnInsert: {
          institutionCode: String(institutionCode).trim().toUpperCase(),
        },
        ...(subjectId ? { $set: { subjectId } } : {}),
        $inc: {
          aiRequestsCount: aiRequests,
          embeddingCallsCount: embeddingCalls,
          embeddedChunksCount: embeddedChunks,
          quizGeneratedCount: quizGenerated,
          estimatedTokensUsed: estimatedTokens,
        },
      },
      { upsert: true }
    );
  } catch (err) {
    console.error("LearningUsage tracking error:", err.message);
  }
};

const getDailyAiRequestCount = async (userId, userRole) => {
  if (!userId || !userRole) return 0;
  const doc = await LearningUsage.findOne({
    user: userId,
    userRole,
    dateKey: getTodayKey(),
  })
    .select("aiRequestsCount")
    .lean();
  return doc?.aiRequestsCount || 0;
};

module.exports = LearningUsage;
module.exports.trackLearningUsage = trackLearningUsage;
module.exports.getDailyAiRequestCount = getDailyAiRequestCount;
