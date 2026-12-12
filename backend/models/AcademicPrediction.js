const mongoose = require("mongoose");

const contributingFactorSchema = new mongoose.Schema(
  {
    feature: { type: String, required: true, trim: true },
    label: { type: String, required: true, trim: true },
    observedValue: { type: Number, default: null },
    impact: { type: Number, required: true },
    direction: {
      type: String,
      enum: [
        "increases_risk_or_lowers_score",
        "decreases_risk_or_raises_score",
        "neutral",
      ],
      default: "neutral",
    },
    explanation: { type: String, trim: true, default: "" },
  },
  { _id: false }
);

const academicPredictionSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: true,
    },
    studentId: {
      type: String,
      required: true,
      trim: true,
    },
    institutionCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    subjectName: {
      type: String,
      trim: true,
      default: "OVERALL",
    },
    predictionTarget: {
      type: String,
      enum: [
        "future_assessment_score",
        "future_performance_trend",
        "academic_risk_probability",
        "subject_risk_probability",
        "attendance_forecast",
      ],
      required: true,
    },
    forecastHorizon: {
      type: String,
      default: "30d",
      trim: true,
    },
    isPrediction: {
      type: Boolean,
      default: true,
    },
    predictedValue: {
      type: Number,
      default: null,
    },
    currentObservedValue: {
      type: Number,
      default: null,
    },
    riskProbability: {
      type: Number,
      min: 0,
      max: 1,
      default: null,
    },
    isProbabilityCalibrated: {
      type: Boolean,
      default: false,
    },
    riskCategory: {
      type: String,
      enum: ["low", "moderate", "high", "insufficient_data"],
      default: "insufficient_data",
    },
    contributingFactors: {
      type: [contributingFactorSchema],
      default: [],
    },
    globalFeatureImportance: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    uncertainty: {
      supported: { type: Boolean, default: false },
      method: { type: String, default: null },
      lowerBound: { type: Number, default: null },
      upperBound: { type: Number, default: null },
      stdEstimate: { type: Number, default: null },
      note: { type: String, default: "" },
    },
    modelVersion: {
      type: String,
      default: null,
      trim: true,
    },
    dataSufficiencyStatus: {
      type: String,
      enum: ["sufficient", "insufficient_data", "fallback_rule_based"],
      required: true,
      default: "insufficient_data",
    },
    notes: {
      type: [String],
      default: [],
    },
    geminiGuidance: {
      source: { type: String, default: "" },
      summary: { type: String, default: "" },
      studentRecommendations: { type: [String], default: [] },
      teacherActions: { type: [String], default: [] },
      parentGuidance: { type: String, default: "" },
      generatedAt: { type: Date, default: null },
    },
    predictionTimestamp: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

academicPredictionSchema.index(
  { student: 1, subjectName: 1, predictionTarget: 1, forecastHorizon: 1 },
  { unique: true }
);
academicPredictionSchema.index({
  institutionCode: 1,
  predictionTarget: 1,
  riskCategory: 1,
  predictionTimestamp: -1,
});

module.exports =
  mongoose.models.AcademicPrediction ||
  mongoose.model("AcademicPrediction", academicPredictionSchema);