const { GoogleGenAI } = require("@google/genai");

let genAIClient = null;
const getClient = () => {
  const apiKey = String(process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) return null;
  if (!genAIClient) genAIClient = new GoogleGenAI({ apiKey });
  return genAIClient;
};

const withTimeout = (promise, ms = 10000) =>
  Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error("Gemini guidance timeout")), ms)),
  ]);

const buildDeterministicGuidance = (scorePred, riskPred, subjectPreds = []) => {
  const status = riskPred?.dataSufficiencyStatus || scorePred?.dataSufficiencyStatus || "insufficient_data";
  if (status !== "sufficient") {
    return {
      source: "deterministic-fallback",
      summary:
        "Historical academic records are still being accumulated for machine learning forecasts. Continue tracking attendance, assignments, and assessments.",
      studentRecommendations: [
        "Submit upcoming assignments on time and attend scheduled classes regularly.",
        "Review recent study materials from the AI Learning Assistant.",
      ],
      teacherActions: ["Monitor baseline attendance and assignment submissions."],
      parentGuidance:
        "Baseline records are still being collected. Encourage consistent daily study and attendance.",
      generatedAt: new Date(),
    };
  }

  const predScore = scorePred?.predictedValue;
  const riskCat = riskPred?.riskCategory || scorePred?.riskCategory || "low";
  const topFactors = (riskPred?.contributingFactors?.length
    ? riskPred.contributingFactors
    : scorePred?.contributingFactors || []
  )
    .slice(0, 3)
    .map((f) => f.explanation);

  const riskySubjects = subjectPreds
    .filter((s) => s.riskCategory === "high" || s.riskCategory === "moderate")
    .map((s) => s.subjectToken || s.subjectName)
    .filter(Boolean);

  return {
    source: "deterministic-from-ml",
    summary: `Forecasted next-window academic score is ${
      predScore !== null && predScore !== undefined ? `${predScore}%` : "N/A"
    } (${riskCat} support tier). Key drivers: ${topFactors.join(" ") || "historical performance patterns."}`,
    studentRecommendations: [
      riskySubjects.length
        ? `Prioritize structured revision in: ${riskySubjects.join(", ")}.`
        : "Maintain regular weekly concept revision across all enrolled subjects.",
      "Keep attendance consistent and complete pending assignments ahead of deadlines.",
    ],
    teacherActions:
      riskCat === "high" || riskCat === "moderate"
        ? [
            "Review ML risk factors and schedule a supportive 1-on-1 check-in.",
            riskySubjects.length
              ? `Assign targeted revision materials for ${riskySubjects.join(", ")}.`
              : "Monitor upcoming assignment completion closely.",
          ]
        : ["Recognize steady progress and offer enrichment practice."],
    parentGuidance:
      riskCat === "high" || riskCat === "moderate"
        ? "Extra academic support is helpful right now—encourage daily study routines, on-time assignments, and check teacher-reviewed recommendations."
        : "Progress is forecasted to remain steady. Keep supporting regular study habits.",
    generatedAt: new Date(),
  };
};

const generatePredictionGuidance = async (predictions = []) => {
  const scorePred = predictions.find((p) => p.prediction_target === "future_assessment_score");
  const riskPred = predictions.find((p) => p.prediction_target === "academic_risk_probability");
  const subjectPreds = predictions.filter((p) => p.prediction_target === "subject_risk_probability");

  const fallback = buildDeterministicGuidance(scorePred, riskPred, subjectPreds);
  if (!scorePred || scorePred.data_sufficiency_status !== "sufficient") {
    return fallback;
  }

  const client = getClient();
  if (!client) return fallback;

  const validatedInput = {
    forecastHorizon: scorePred.forecast_horizon,
    predictedScore: scorePred.predicted_value,
    currentObservedScore: scorePred.current_observed_value,
    riskCategory: riskPred?.risk_category || scorePred.risk_category,
    riskProbability: riskPred?.is_probability_calibrated ? riskPred.risk_probability : null,
    topContributingFactors: (riskPred?.contributing_factors || scorePred.contributing_factors || []).map((f) => ({
      factor: f.label,
      observed: f.observed_value,
      explanation: f.explanation,
    })),
    atRiskSubjects: subjectPreds
      .filter((s) => ["high", "moderate"].includes(s.risk_category))
      .map((s) => s.subject_token),
  };

  const model = String(process.env.GEMINI_MODEL || "gemini-2.5-flash").trim();
  const systemInstruction = [
    "You translate validated ML academic predictions into supportive, readable guidance.",
    "STRICT RULES: Use ONLY numbers and subjects present in the provided JSON. NEVER invent accuracy, probabilities, marks, or student details.",
    "Return ONLY valid JSON with keys: summary (string), studentRecommendations (string[]), teacherActions (string[]), parentGuidance (string).",
  ].join("\n");

  try {
    const resp = await withTimeout(
      client.models.generateContent({
        model,
        contents: `Convert this validated ML prediction output into supportive academic recommendations:\n${JSON.stringify(
          validatedInput
        )}`,
        config: { systemInstruction, temperature: 0.3, maxOutputTokens: 500 },
      }),
      10000
    );
    const cleaned = String(resp?.text || "")
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```\s*$/i, "")
      .trim();
    const parsed = JSON.parse(cleaned);

    return {
      source: "gemini-grounded-on-ml",
      summary: typeof parsed.summary === "string" && parsed.summary.trim() ? parsed.summary.trim() : fallback.summary,
      studentRecommendations: Array.isArray(parsed.studentRecommendations)
        ? parsed.studentRecommendations
        : fallback.studentRecommendations,
      teacherActions: Array.isArray(parsed.teacherActions) ? parsed.teacherActions : fallback.teacherActions,
      parentGuidance:
        typeof parsed.parentGuidance === "string" && parsed.parentGuidance.trim()
          ? parsed.parentGuidance.trim()
          : fallback.parentGuidance,
      generatedAt: new Date(),
    };
  } catch {
    return fallback;
  }
};

module.exports = {
  generatePredictionGuidance,
};