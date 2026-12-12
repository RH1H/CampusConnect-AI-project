const AcademicPrediction = require("../models/AcademicPrediction");
const MLModelRegistry = require("../models/MLModelRegistry");
const ModelTrainingJob = require("../models/ModelTrainingJob");
const AcademicIntervention = require("../models/AcademicIntervention");
const LearningDocument = require("../models/LearningDocument");
const Student = require("../models/Student");
const TeacherAssignment = require("../models/TeacherAssignment");
const pythonMlClient = require("./pythonMlClient");
const {
  buildStudentMlSnapshot,
  buildInstitutionTrainingSamples,
} = require("./predictiveDatasetService");
const { generatePredictionGuidance } = require("./predictiveGuidanceService");
const { assessAndPersistStudentRisk } = require("./riskAssessmentService");
const { getAssignedStudentScopeForTeacher } = require("./performanceAnalyticsService");

const normalizeInst = (v) => String(v ?? "").trim().toUpperCase();
const exactRegex = (v) => new RegExp(`^${String(v ?? "").trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");

const syncRegistryFromPythonResult = async (institutionCode, result) => {
  if (!result?.tasks) return;
  const version = result.model_version || `check-${Date.now()}`;

  for (const [task, info] of Object.entries(result.tasks)) {
    if (!info) continue;
    const status = info.status === "trained" ? "trained" : "insufficient_data";
    if (status === "trained") {
      await MLModelRegistry.updateMany(
        { institutionCode, task, isActive: true },
        { $set: { isActive: false } }
      );
    }

    await MLModelRegistry.findOneAndUpdate(
      { institutionCode, task, version: info.version || version },
      {
        institutionCode,
        task,
        version: info.version || version,
        selectedModel: info.selected_model || "",
        status,
        isActive: status === "trained",
        isCalibrated: Boolean(info.is_calibrated),
        beatsBaseline: Boolean(info.beats_baseline),
        baselineMetrics: info.baseline_metrics || {},
        metrics: info.selected_test_metrics || {},
        candidateComparisons: info.candidate_comparisons || [],
        globalFeatureImportance: info.global_feature_importance || [],
        featureDefinitions: result.feature_definitions || {},
        datasetSummary: info.dataset_summary || {
          total_samples: info.sample_count || 0,
          unique_students: info.unique_students || 0,
        },
        reason: info.reason || "",
        trainedAt: info.trained_at ? new Date(info.trained_at) : new Date(),
      },
      { upsert: true, returnDocument: "after" }
    );
  }
};

const getPredictiveHealth = async () => {
  const py = await pythonMlClient.checkHealth();
  return {
    nodePredictiveReady: true,
    pythonServiceAvailable: py.ok,
    pythonHealth: py.ok ? py.data : null,
    fallbackModeActive: !py.ok,
    message: py.ok
      ? "Python ML microservice is online."
      : "Python ML microservice is unavailable; rule-based risk assessment fallback is active.",
  };
};

const startInstitutionTraining = async (institutionCode, { forecastHorizonDays = 30, riskScoreThreshold = 50, requestedBy = null } = {}) => {
  const inst = normalizeInst(institutionCode);
  const dataset = await buildInstitutionTrainingSamples(inst, {
    forecastHorizonDays,
    riskScoreThreshold,
  });

  const pyRes = await pythonMlClient.triggerTraining({
    institution_token: inst,
    forecast_horizon_days: forecastHorizonDays,
    risk_score_threshold: riskScoreThreshold,
    samples: dataset.samples,
    requested_by_role: "admin",
  });

  if (!pyRes.ok) {
    const failedJob = await ModelTrainingJob.create({
      jobId: `local-err-${Date.now()}`,
      institutionCode: inst,
      requestedBy,
      forecastHorizonDays,
      riskScoreThreshold,
      status: "failed",
      sampleCount: dataset.samples.length,
      uniqueStudents: dataset.uniqueStudentsWithPairs,
      message: pyRes.message,
      error: pyRes.message,
      completedAt: new Date(),
    });
    return { ok: false, unavailable: pyRes.unavailable, job: failedJob };
  }

  const job = await ModelTrainingJob.create({
    jobId: pyRes.data.job_id,
    institutionCode: inst,
    requestedBy,
    forecastHorizonDays,
    riskScoreThreshold,
    status: pyRes.data.status || "queued",
    sampleCount: dataset.samples.length,
    uniqueStudents: dataset.uniqueStudentsWithPairs,
    message: "Training job submitted to Python AI engine.",
    submittedAt: new Date(pyRes.data.submitted_at || Date.now()),
  });

  return { ok: true, job, datasetStats: { activeStudents: dataset.totalActiveStudents, uniqueStudentsWithPairs: dataset.uniqueStudentsWithPairs, sampleCount: dataset.samples.length } };
};

const refreshTrainingStatus = async (institutionCode) => {
  const inst = normalizeInst(institutionCode);
  const latestJob = await ModelTrainingJob.findOne({ institutionCode: inst })
    .sort({ submittedAt: -1 });

  if (!latestJob) {
    return { job: null, message: "No training jobs submitted yet for this institution." };
  }

  if (["queued", "running"].includes(latestJob.status)) {
    const pyStatus = await pythonMlClient.getTrainingJobStatus(latestJob.jobId);
    if (pyStatus.ok && pyStatus.data) {
      latestJob.status = pyStatus.data.status;
      latestJob.message = pyStatus.data.message || latestJob.message;
      latestJob.error = pyStatus.data.error || null;
      latestJob.startedAt = pyStatus.data.started_at ? new Date(pyStatus.data.started_at) : latestJob.startedAt;
      latestJob.completedAt = pyStatus.data.completed_at ? new Date(pyStatus.data.completed_at) : latestJob.completedAt;
      if (pyStatus.data.result) {
        latestJob.resultSummary = pyStatus.data.result;
        await syncRegistryFromPythonResult(inst, pyStatus.data.result);
      }
      await latestJob.save();
    }
  }

  return { job: latestJob.toObject() };
};

const getModelMetricsAndHistory = async (institutionCode) => {
  const inst = normalizeInst(institutionCode);
  await refreshTrainingStatus(inst);
  const activeModels = await MLModelRegistry.find({ institutionCode: inst, isActive: true }).lean();
  const history = await MLModelRegistry.find({ institutionCode: inst })
    .sort({ trainedAt: -1 })
    .limit(25)
    .lean();
  const latestJob = await ModelTrainingJob.findOne({ institutionCode: inst })
    .sort({ submittedAt: -1 })
    .lean();

  return {
    institutionCode: inst,
    activeModels,
    history,
    latestJob,
  };
};

const persistFallbackPrediction = async (student, ruleOutcome, horizonDays = 30, reasonNote = "") => {
  const normRisk =
    ruleOutcome?.riskAssessment?.riskLevel === "medium"
      ? "moderate"
      : ruleOutcome?.riskAssessment?.riskLevel || "insufficient_data";
  const currentAvg = ruleOutcome?.analytics?.academics?.hasData
    ? ruleOutcome.analytics.academics.averagePercentage
    : null;

  const doc = await AcademicPrediction.findOneAndUpdate(
    {
      student: student._id,
      subjectName: "OVERALL",
      predictionTarget: "academic_risk_probability",
      forecastHorizon: `${horizonDays}d`,
    },
    {
      student: student._id,
      studentId: student.studentId,
      institutionCode: normalizeInst(student.institutionCode),
      subjectName: "OVERALL",
      predictionTarget: "academic_risk_probability",
      forecastHorizon: `${horizonDays}d`,
      isPrediction: false,
      predictedValue: null,
      currentObservedValue: currentAvg,
      riskProbability: null,
      isProbabilityCalibrated: false,
      riskCategory: normRisk,
      contributingFactors: [],
      globalFeatureImportance: [],
      uncertainty: {
        supported: false,
        note: reasonNote || "Displayed from rule-based risk fallback.",
      },
      modelVersion: null,
      dataSufficiencyStatus: normRisk === "insufficient_data" ? "insufficient_data" : "fallback_rule_based",
      notes: [reasonNote || "Rule-based fallback active; no ML forecast fabricated."],
      predictionTimestamp: new Date(),
    },
    { upsert: true, returnDocument: "after" }
  ).lean();

  return [doc];
};

const generateAndPersistStudentPrediction = async (studentId, { forecastHorizonDays = 30 } = {}) => {
  const student = await Student.findById(studentId).lean();
  if (!student) return null;

  const inst = normalizeInst(student.institutionCode);
  const ruleOutcome = await assessAndPersistStudentRisk(student._id, inst);
  const snapshot = await buildStudentMlSnapshot(student._id, inst);

  const pyRes = await pythonMlClient.predictStudent({
    institution_token: inst,
    forecast_horizon_days: forecastHorizonDays,
    snapshot,
    include_subject_predictions: true,
    include_attendance_forecast: true,
  });

  if (!pyRes.ok || !pyRes.data?.predictions?.length) {
    const fallbackDocs = await persistFallbackPrediction(
      student,
      ruleOutcome,
      forecastHorizonDays,
      pyRes.unavailable
        ? "Python ML service offline; showing rule-based risk fallback."
        : "Insufficient ML training history; showing rule-based risk fallback."
    );
    return {
      student,
      predictions: fallbackDocs,
      guidance: await generatePredictionGuidance([]),
      fallbackUsed: true,
      ruleOutcome,
    };
  }

  const rawItems = pyRes.data.predictions;
  const guidance = await generatePredictionGuidance(rawItems);
  const saved = [];

  for (const item of rawItems) {
    const subjName = item.subject_token || "OVERALL";
    const doc = await AcademicPrediction.findOneAndUpdate(
      {
        student: student._id,
        subjectName: subjName,
        predictionTarget: item.prediction_target,
        forecastHorizon: item.forecast_horizon,
      },
      {
        student: student._id,
        studentId: student.studentId,
        institutionCode: inst,
        subjectName: subjName,
        predictionTarget: item.prediction_target,
        forecastHorizon: item.forecast_horizon,
        isPrediction: Boolean(item.is_prediction),
        predictedValue: item.predicted_value,
        currentObservedValue: item.current_observed_value,
        riskProbability: item.risk_probability,
        isProbabilityCalibrated: Boolean(item.is_probability_calibrated),
        riskCategory: item.risk_category,
        contributingFactors: (item.contributing_factors || []).map((f) => ({
          feature: f.feature,
          label: f.label,
          observedValue: f.observed_value,
          impact: f.impact,
          direction: f.direction,
          explanation: f.explanation,
        })),
        globalFeatureImportance: item.global_feature_importance || [],
        uncertainty: {
          supported: Boolean(item.uncertainty?.supported),
          method: item.uncertainty?.method || null,
          lowerBound: item.uncertainty?.lower_bound ?? null,
          upperBound: item.uncertainty?.upper_bound ?? null,
          stdEstimate: item.uncertainty?.std_estimate ?? null,
          note: item.uncertainty?.note || "",
        },
        modelVersion: item.model_version || null,
        dataSufficiencyStatus: item.data_sufficiency_status,
        notes: item.notes || [],
        geminiGuidance: guidance,
        predictionTimestamp: new Date(item.prediction_timestamp || Date.now()),
      },
      { upsert: true, returnDocument: "after" }
    ).lean();
    saved.push(doc);
  }

  return {
    student,
    predictions: saved,
    guidance,
    fallbackUsed: saved.every((s) => s.dataSufficiencyStatus !== "sufficient"),
    ruleOutcome,
  };
};

const getSuggestedStudyMaterials = async (student, weakSubjects = []) => {
  if (!student) return [];
  const query = {
    institutionCode: exactRegex(student.institutionCode),
    processingStatus: "Ready",
    $or: [
      { visibility: "subject_students", course: exactRegex(student.course), semester: exactRegex(student.semester) },
      { uploadedBy: student._id, userRole: "student" },
    ],
  };
  if (weakSubjects.length > 0) {
    query.subjectName = { $in: weakSubjects.map((s) => exactRegex(s)) };
  }
  return LearningDocument.find(query)
    .select("learningDocId title subjectName fileType totalPages createdAt")
    .sort({ createdAt: -1 })
    .limit(6)
    .lean();
};

const getStudentPredictionsView = async (studentId, { refresh = false } = {}) => {
  let student = await Student.findById(studentId)
    .select("_id studentId firstName lastName institutionCode course academicYear semester section")
    .lean();
  if (!student) return null;

  let predictions = [];
  let guidance = null;
  let fallbackUsed = false;

  if (refresh) {
    const gen = await generateAndPersistStudentPrediction(studentId);
    predictions = gen?.predictions || [];
    guidance = gen?.guidance || null;
    fallbackUsed = Boolean(gen?.fallbackUsed);
  } else {
    predictions = await AcademicPrediction.find({ student: studentId })
      .sort({ predictionTimestamp: -1 })
      .lean();
    if (!predictions.length) {
      const gen = await generateAndPersistStudentPrediction(studentId);
      predictions = gen?.predictions || [];
      guidance = gen?.guidance || null;
      fallbackUsed = Boolean(gen?.fallbackUsed);
    } else {
      guidance = predictions.find((p) => p.geminiGuidance?.summary)?.geminiGuidance || null;
      fallbackUsed = predictions.every((p) => p.dataSufficiencyStatus !== "sufficient");
    }
  }

  const weakSubjects = predictions
    .filter((p) => p.predictionTarget === "subject_risk_probability" && ["high", "moderate"].includes(p.riskCategory))
    .map((p) => p.subjectName);

  const studyMaterials = await getSuggestedStudyMaterials(student, weakSubjects);

  return {
    student: {
      _id: student._id,
      studentId: student.studentId,
      name: `${student.firstName} ${student.lastName}`.trim(),
      institutionCode: student.institutionCode,
      course: student.course,
      semester: student.semester,
      section: student.section,
    },
    predictions,
    guidance,
    fallbackUsed,
    suggestedStudyMaterials: studyMaterials,
  };
};

const getClassCohortPredictions = async (assignmentId, teacher) => {
  const assignment = await TeacherAssignment.findOne({
    _id: assignmentId,
    teacher: teacher._id,
    institutionCode: exactRegex(teacher.institutionCode),
    status: "Active",
  }).lean();
  if (!assignment) return null;

  const scope = await getAssignedStudentScopeForTeacher(teacher);
  const matchingIds = [];
  for (const sid of scope.studentIds) {
    const subjs = scope.subjectNamesByStudentId.get(String(sid)) || [];
    if (subjs.some((s) => s.toLowerCase() === assignment.subject.toLowerCase())) {
      matchingIds.push(sid);
    }
  }

  const students = await Student.find({ _id: { $in: matchingIds }, status: "Active" })
    .select("_id studentId firstName lastName course semester section")
    .lean();

  const rows = [];
  for (const st of students) {
    const view = await getStudentPredictionsView(st._id, { refresh: true });
    const scorePred = view?.predictions.find((p) => p.predictionTarget === "future_assessment_score") || null;
    const riskPred = view?.predictions.find((p) => p.predictionTarget === "academic_risk_probability") || null;
    const subjPred =
      view?.predictions.find(
        (p) =>
          p.predictionTarget === "subject_risk_probability" &&
          String(p.subjectName).toLowerCase() === assignment.subject.toLowerCase()
      ) || null;

    rows.push({
      student: view.student,
      scorePrediction: scorePred,
      riskPrediction: riskPred,
      subjectPrediction: subjPred,
      guidance: view.guidance,
      fallbackUsed: view.fallbackUsed,
    });
  }

  const sufficientScores = rows.map((r) => r.scorePrediction?.predictedValue).filter((v) => v !== null && v !== undefined);
  const avgForecastedScore = sufficientScores.length
    ? Number((sufficientScores.reduce((a, b) => a + b, 0) / sufficientScores.length).toFixed(2))
    : null;

  return {
    assignment,
    studentCount: rows.length,
    averageForecastedScore: avgForecastedScore,
    atRiskCount: rows.filter((r) => ["high", "moderate"].includes(r.riskPrediction?.riskCategory)).length,
    students: rows,
  };
};

const getInstitutionPredictiveTrends = async (institutionCode) => {
  const inst = normalizeInst(institutionCode);
  const [health, metricsInfo, predictions, activeStudentsCount] = await Promise.all([
    getPredictiveHealth(),
    getModelMetricsAndHistory(inst),
    AcademicPrediction.find({ institutionCode: inst }).lean(),
    Student.countDocuments({ institutionCode: exactRegex(inst), status: "Active" }),
  ]);

  const riskPreds = predictions.filter((p) => p.predictionTarget === "academic_risk_probability");
  const scorePreds = predictions.filter(
    (p) => p.predictionTarget === "future_assessment_score" && p.dataSufficiencyStatus === "sufficient"
  );
  const subjPreds = predictions.filter((p) => p.predictionTarget === "subject_risk_probability");

  const riskDistribution = {
    low: riskPreds.filter((p) => p.riskCategory === "low").length,
    moderate: riskPreds.filter((p) => p.riskCategory === "moderate").length,
    high: riskPreds.filter((p) => p.riskCategory === "high").length,
    insufficient_data: riskPreds.filter((p) => p.riskCategory === "insufficient_data").length,
  };

  const subjMap = new Map();
  for (const sp of subjPreds) {
    const b = subjMap.get(sp.subjectName) || { subject: sp.subjectName, total: 0, high: 0, moderate: 0, low: 0 };
    b.total += 1;
    if (sp.riskCategory === "high") b.high += 1;
    else if (sp.riskCategory === "moderate") b.moderate += 1;
    else if (sp.riskCategory === "low") b.low += 1;
    subjMap.set(sp.subjectName, b);
  }

  const avgForecastScore = scorePreds.length
    ? Number((scorePreds.reduce((s, p) => s + Number(p.predictedValue || 0), 0) / scorePreds.length).toFixed(2))
    : null;

  return {
    institutionCode: inst,
    health,
    activeStudentsCount,
    predictedStudentsCount: riskPreds.length,
    averageForecastScore: avgForecastScore,
    riskDistribution,
    subjectWiseRisk: Array.from(subjMap.values()),
    ...metricsInfo,
  };
};

const runWhatIfAnalysis = async (studentId, scenario) => {
  const student = await Student.findById(studentId).select("_id institutionCode").lean();
  if (!student) return null;

  const inst = normalizeInst(student.institutionCode);
  const snapshot = await buildStudentMlSnapshot(student._id, inst);
  const pyRes = await pythonMlClient.runWhatIf({
    institution_token: inst,
    forecast_horizon_days: 30,
    snapshot,
    scenario: {
      target_attendance_pct: scenario.targetAttendancePct ?? null,
      target_assignment_completion_rate:
        scenario.targetAssignmentCompletionRate !== undefined && scenario.targetAssignmentCompletionRate !== null
          ? Number(scenario.targetAssignmentCompletionRate) / 100
          : null,
      target_late_submission_rate:
        scenario.targetLateSubmissionRate !== undefined && scenario.targetLateSubmissionRate !== null
          ? Number(scenario.targetLateSubmissionRate) / 100
          : null,
      assessment_score_delta: scenario.assessmentScoreDelta ?? null,
    },
  });

  if (!pyRes.ok) {
    return {
      dataSufficiencyStatus: pyRes.unavailable ? "service_unavailable" : "insufficient_data",
      message: pyRes.message,
      disclaimer:
        "What-if simulation requires trained ML models and an online Python AI engine.",
    };
  }

  return pyRes.data;
};

const createMlSuggestedIntervention = async (teacher, { studentId, subjectName = "", followUpDate = null }) => {
  const student = await Student.findOne({
    _id: studentId,
    institutionCode: exactRegex(teacher.institutionCode),
    status: "Active",
  }).lean();
  if (!student) return { ok: false, status: 404, message: "Student not found." };

  const view = await getStudentPredictionsView(student._id, { refresh: true });
  const riskPred = view?.predictions.find((p) => p.predictionTarget === "academic_risk_probability");
  const scorePred = view?.predictions.find((p) => p.predictionTarget === "future_assessment_score");

  const indicators = (riskPred?.contributingFactors || scorePred?.contributingFactors || [])
    .slice(0, 4)
    .map((f) => f.explanation);

  const actions = [
    ...(view?.guidance?.teacherActions || []),
    ...(view?.guidance?.studentRecommendations || []),
  ];

  const doc = await AcademicIntervention.create({
    student: student._id,
    studentId: student.studentId,
    teacher: teacher._id,
    teacherId: teacher.teacherId,
    institutionCode: normalizeInst(teacher.institutionCode),
    subjectName: subjectName || "General Academic Support",
    identifiedConcern:
      view?.guidance?.summary ||
      "ML predictive model flagged elevated academic risk requiring supportive review.",
    riskIndicators: indicators,
    recommendedActions: actions.length
      ? actions
      : ["Schedule teacher mentoring check-in", "Assign targeted subject revision"],
    followUpDate: followUpDate ? new Date(followUpDate) : null,
    sourceType: "predictive_ml",
    reviewStatus: "Suggested",
    predictionSnapshot: {
      modelVersion: riskPred?.modelVersion || scorePred?.modelVersion || null,
      riskProbability: riskPred?.riskProbability ?? null,
      predictedScore: scorePred?.predictedValue ?? null,
      riskCategory: riskPred?.riskCategory || scorePred?.riskCategory || null,
    },
    outcomeMetrics: {
      baselineScore: scorePred?.currentObservedValue ?? null,
    },
  });

  return { ok: true, intervention: doc };
};

module.exports = {
  getPredictiveHealth,
  startInstitutionTraining,
  refreshTrainingStatus,
  getModelMetricsAndHistory,
  generateAndPersistStudentPrediction,
  getStudentPredictionsView,
  getClassCohortPredictions,
  getInstitutionPredictiveTrends,
  runWhatIfAnalysis,
  createMlSuggestedIntervention,
};