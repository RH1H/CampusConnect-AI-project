const mongoose = require("mongoose");

const modelTrainingJobSchema = new mongoose.Schema(
  {
    jobId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    institutionCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      default: null,
    },
    requestedByRole: {
      type: String,
      default: "admin",
      trim: true,
    },
    forecastHorizonDays: {
      type: Number,
      default: 30,
    },
    riskScoreThreshold: {
      type: Number,
      default: 50,
    },
    status: {
      type: String,
      enum: ["queued", "running", "completed", "insufficient_data", "failed"],
      default: "queued",
    },
    sampleCount: {
      type: Number,
      default: 0,
    },
    uniqueStudents: {
      type: Number,
      default: 0,
    },
    message: {
      type: String,
      default: "",
      trim: true,
    },
    error: {
      type: String,
      default: null,
    },
    resultSummary: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    submittedAt: {
      type: Date,
      default: Date.now,
    },
    startedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

modelTrainingJobSchema.index({ institutionCode: 1, submittedAt: -1 });

module.exports =
  mongoose.models.ModelTrainingJob ||
  mongoose.model("ModelTrainingJob", modelTrainingJobSchema);