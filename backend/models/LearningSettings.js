
const mongoose = require("mongoose");

const learningSettingsSchema = new mongoose.Schema(
  {
    institutionCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      default: "GLOBAL",
    },
    maxUploadSizeMb: {
      type: Number,
      min: 1,
      max: 100,
      default: () => Number(process.env.LEARNING_MAX_FILE_SIZE_MB) || 20,
    },
    maxDocumentsPerUser: {
      type: Number,
      min: 1,
      max: 500,
      default: () => Number(process.env.LEARNING_MAX_DOCS_PER_STUDENT) || 25,
    },
    dailyAiRequestLimit: {
      type: Number,
      min: 5,
      max: 5000,
      default: () => Number(process.env.LEARNING_DAILY_AI_LIMIT) || 100,
    },
    chunkSizeTokens: {
      type: Number,
      min: 200,
      max: 2000,
      default: () => Number(process.env.RAG_CHUNK_TOKENS) || 800,
    },
    chunkOverlapTokens: {
      type: Number,
      min: 0,
      max: 500,
      default: () => Number(process.env.RAG_CHUNK_OVERLAP_TOKENS) || 120,
    },
    retrievalTopK: {
      type: Number,
      min: 1,
      max: 20,
      default: () => Number(process.env.RAG_TOP_K) || 5,
    },
    minSimilarityScore: {
      type: Number,
      min: 0,
      max: 1,
      default: () => Number(process.env.RAG_MIN_SIMILARITY_SCORE) || 0.62,
    },
    enabledFeatures: {
      qa: { type: Boolean, default: true },
      summarization: { type: Boolean, default: true },
      conceptExplanation: { type: Boolean, default: true },
      quizGenerator: { type: Boolean, default: true },
      flashcards: { type: Boolean, default: true },
      examPreparation: { type: Boolean, default: true },
      multilingual: { type: Boolean, default: true },
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

learningSettingsSchema.pre("validate", function () {
  if (this.chunkOverlapTokens >= this.chunkSizeTokens) {
    this.invalidate(
      "chunkOverlapTokens",
      "Chunk overlap tokens must be smaller than chunk size tokens."
    );
  }
});

const LearningSettings =
  mongoose.models.LearningSettings ||
  mongoose.model("LearningSettings", learningSettingsSchema);

const getLearningSettings = async (institutionCode = "GLOBAL") => {
  const code = String(institutionCode || "GLOBAL").trim().toUpperCase() || "GLOBAL";
  let settings = await LearningSettings.findOne({ institutionCode: code }).lean();
  if (!settings && code !== "GLOBAL") {
    settings = await LearningSettings.findOne({ institutionCode: "GLOBAL" }).lean();
  }
  if (!settings) {
    return {
      institutionCode: code,
      maxUploadSizeMb: Number(process.env.LEARNING_MAX_FILE_SIZE_MB) || 20,
      maxDocumentsPerUser: Number(process.env.LEARNING_MAX_DOCS_PER_STUDENT) || 25,
      dailyAiRequestLimit: Number(process.env.LEARNING_DAILY_AI_LIMIT) || 100,
      chunkSizeTokens: Number(process.env.RAG_CHUNK_TOKENS) || 800,
      chunkOverlapTokens: Number(process.env.RAG_CHUNK_OVERLAP_TOKENS) || 120,
      retrievalTopK: Number(process.env.RAG_TOP_K) || 5,
      minSimilarityScore: Number(process.env.RAG_MIN_SIMILARITY_SCORE) || 0.62,
      enabledFeatures: {
        qa: true,
        summarization: true,
        conceptExplanation: true,
        quizGenerator: true,
        flashcards: true,
        examPreparation: true,
        multilingual: true,
      },
    };
  }
  return settings;
};

module.exports = LearningSettings;
module.exports.getLearningSettings = getLearningSettings;
