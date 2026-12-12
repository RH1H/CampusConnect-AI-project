const mongoose = require("mongoose");

const mlModelRegistrySchema = new mongoose.Schema(
  {
    institutionCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    task: {
      type: String,
      enum: [
        "future_assessment_score",
        "academic_risk_probability",
        "subject_risk_probability",
        "attendance_forecast",
      ],
      required: true,
    },
    version: {
      type: String,
      required: true,
      trim: true,
    },
    selectedModel: {
      type: String,
      default: "",
      trim: true,
    },
    status: {
      type: String,
      enum: ["trained", "insufficient_data", "failed"],
      required: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    isCalibrated: {
      type: Boolean,
      default: false,
    },
    beatsBaseline: {
      type: Boolean,
      default: false,
    },
    baselineMetrics: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    metrics: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    candidateComparisons: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    globalFeatureImportance: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    featureDefinitions: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    datasetSummary: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    reason: {
      type: String,
      default: "",
      trim: true,
    },
    trainedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

mlModelRegistrySchema.index({ institutionCode: 1, task: 1, version: 1 }, { unique: true });
mlModelRegistrySchema.index({ institutionCode: 1, task: 1, isActive: 1, trainedAt: -1 });

module.exports =
  mongoose.models.MLModelRegistry ||
  mongoose.model("MLModelRegistry", mlModelRegistrySchema);