const mongoose = require("mongoose");
const Admin = require("../models/Admin");
const Student = require("../models/Student");
const TeacherAssignment = require("../models/TeacherAssignment");
const AcademicIntervention = require("../models/AcademicIntervention");
const predictiveService = require("../services/predictiveAcademicService");
const { getAssignedStudentScopeForTeacher } = require("../services/performanceAnalyticsService");

const normalizeLower = (v) => String(v ?? "").trim().toLowerCase();

const resolveAdminInstitution = async (req) => {
  const adminId = req.admin?.id || req.user?.id;
  if (!adminId || !mongoose.Types.ObjectId.isValid(adminId)) return null;
  const admin = await Admin.findById(adminId).select("institutionCode status").lean();
  if (!admin || admin.status !== "Active") return null;
  const ownInst = String(admin.institutionCode || "").trim().toUpperCase();
  const reqInst = String(req.body?.institutionCode || req.query?.institutionCode || "").trim().toUpperCase();
  return ownInst || reqInst || "";
};

const authorizeStudentPredictiveAccess = async (req, targetStudentId) => {
  if (!mongoose.Types.ObjectId.isValid(targetStudentId)) {
    return { ok: false, status: 400, message: "Invalid student ID." };
  }
  const user = req.analyticsUser;
  if (!user) return { ok: false, status: 401, message: "Authentication required." };

  const student = await Student.findById(targetStudentId).lean();
  if (!student) return { ok: false, status: 404, message: "Student not found." };

  if (user.role === "student") {
    if (String(student._id) !== String(user.objectId)) {
      return { ok: false, status: 403, message: "Students can only access their own predictions." };
    }
    return { ok: true, student };
  }
  if (user.role === "parent") {
    if (
      !user.studentObjectId ||
      String(user.studentObjectId) !== String(student._id) ||
      normalizeLower(user.institutionCode) !== normalizeLower(student.institutionCode)
    ) {
      return { ok: false, status: 403, message: "Parents can only access their verified linked child." };
    }
    return { ok: true, student };
  }
  if (user.role === "teacher") {
    if (normalizeLower(user.institutionCode) !== normalizeLower(student.institutionCode)) {
      return { ok: false, status: 403, message: "Access denied outside your institution." };
    }
    const scope = await getAssignedStudentScopeForTeacher(user.profile);
    if (!scope.studentIds.some((id) => String(id) === String(student._id))) {
      return { ok: false, status: 403, message: "Student is not in your assigned classes/subjects." };
    }
    return { ok: true, student };
  }
  if (user.role === "admin") {
    if (user.institutionCode && normalizeLower(user.institutionCode) !== normalizeLower(student.institutionCode)) {
      return { ok: false, status: 403, message: "Access denied outside your institution." };
    }
    return { ok: true, student };
  }
  return { ok: false, status: 403, message: "Insufficient role permissions." };
};

// GET /api/predictive/health
const getHealth = async (_req, res) => {
  const data = await predictiveService.getPredictiveHealth();
  return res.status(200).json({ success: true, ...data });
};

// GET /api/predictive/student/:studentId
const getStudentPrediction = async (req, res) => {
  try {
    const auth = await authorizeStudentPredictiveAccess(req, req.params.studentId);
    if (!auth.ok) return res.status(auth.status).json({ success: false, message: auth.message });

    const refresh = req.query.refresh === "true";
    const data = await predictiveService.getStudentPredictionsView(auth.student._id, { refresh });
    return res.status(200).json({ success: true, ...data });
  } catch (error) {
    console.error("Predictive student error:", error);
    return res.status(500).json({ success: false, message: "Failed to load student predictions." });
  }
};

// GET /api/predictive/class/:assignmentId
const getClassPrediction = async (req, res) => {
  try {
    const { assignmentId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(assignmentId)) {
      return res.status(400).json({ success: false, message: "Invalid assignment ID." });
    }
    const data = await predictiveService.getClassCohortPredictions(assignmentId, req.teacher);
    if (!data) {
      return res.status(404).json({ success: false, message: "Teacher assignment not found in your scope." });
    }
    return res.status(200).json({ success: true, ...data });
  } catch (error) {
    console.error("Predictive class error:", error);
    return res.status(500).json({ success: false, message: "Failed to load class predictions." });
  }
};

// GET /api/predictive/institution
const getInstitutionPrediction = async (req, res) => {
  try {
    const inst = await resolveAdminInstitution(req);
    if (inst === null) return res.status(403).json({ success: false, message: "Active admin access required." });
    if (!inst) return res.status(400).json({ success: false, message: "institutionCode is required." });

    const data = await predictiveService.getInstitutionPredictiveTrends(inst);
    return res.status(200).json({ success: true, ...data });
  } catch (error) {
    console.error("Predictive institution error:", error);
    return res.status(500).json({ success: false, message: "Failed to load institutional predictive trends." });
  }
};

// POST /api/predictive/generate
const generatePrediction = async (req, res) => {
  try {
    const user = req.analyticsUser;
    let studentId = req.body?.studentId;
    if (!studentId && user.role === "student") studentId = user.id;
    if (!studentId && user.role === "parent") studentId = user.studentObjectId;

    const auth = await authorizeStudentPredictiveAccess(req, studentId);
    if (!auth.ok) return res.status(auth.status).json({ success: false, message: auth.message });

    const horizon = Number(req.body?.forecastHorizonDays || 30);
    const result = await predictiveService.generateAndPersistStudentPrediction(auth.student._id, {
      forecastHorizonDays: horizon,
    });
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    console.error("Generate prediction error:", error);
    return res.status(500).json({ success: false, message: "Failed to generate prediction." });
  }
};

// POST /api/predictive/what-if
const whatIfPrediction = async (req, res) => {
  try {
    const user = req.analyticsUser;
    let studentId = req.body?.studentId;
    if (!studentId && user.role === "student") studentId = user.id;

    const auth = await authorizeStudentPredictiveAccess(req, studentId);
    if (!auth.ok) return res.status(auth.status).json({ success: false, message: auth.message });

    const data = await predictiveService.runWhatIfAnalysis(auth.student._id, req.body?.scenario || {});
    return res.status(200).json({ success: true, ...data });
  } catch (error) {
    console.error("What-if analysis error:", error);
    return res.status(500).json({ success: false, message: "Failed to run what-if simulation." });
  }
};

// POST /api/predictive/admin/train
const trainModels = async (req, res) => {
  try {
    const inst = await resolveAdminInstitution(req);
    if (inst === null) return res.status(403).json({ success: false, message: "Active admin access required." });
    if (!inst) return res.status(400).json({ success: false, message: "institutionCode is required for training." });

    const outcome = await predictiveService.startInstitutionTraining(inst, {
      forecastHorizonDays: Number(req.body?.forecastHorizonDays || 30),
      riskScoreThreshold: Number(req.body?.riskScoreThreshold || 50),
      requestedBy: req.admin?.id || req.user?.id || null,
    });

    if (!outcome.ok) {
      return res.status(outcome.unavailable ? 503 : 400).json({
        success: false,
        message: outcome.job?.message || "Training failed to start.",
        job: outcome.job,
      });
    }

    return res.status(202).json({
      success: true,
      message: "ML model training job queued.",
      job: outcome.job,
      datasetStats: outcome.datasetStats,
    });
  } catch (error) {
    console.error("Train ML models error:", error);
    return res.status(500).json({ success: false, message: "Failed to start ML training." });
  }
};

// GET /api/predictive/admin/training-status
const getTrainingStatus = async (req, res) => {
  try {
    const inst = await resolveAdminInstitution(req);
    if (inst === null) return res.status(403).json({ success: false, message: "Active admin access required." });
    if (!inst) return res.status(400).json({ success: false, message: "institutionCode is required." });

    const data = await predictiveService.refreshTrainingStatus(inst);
    return res.status(200).json({ success: true, ...data });
  } catch (error) {
    console.error("Training status error:", error);
    return res.status(500).json({ success: false, message: "Failed to fetch training status." });
  }
};

// GET /api/predictive/admin/model-metrics
const getModelMetrics = async (req, res) => {
  try {
    const inst = await resolveAdminInstitution(req);
    if (inst === null) return res.status(403).json({ success: false, message: "Active admin access required." });
    if (!inst) return res.status(400).json({ success: false, message: "institutionCode is required." });

    const data = await predictiveService.getModelMetricsAndHistory(inst);
    return res.status(200).json({ success: true, ...data });
  } catch (error) {
    console.error("Model metrics error:", error);
    return res.status(500).json({ success: false, message: "Failed to fetch model metrics." });
  }
};

// GET /api/predictive/teacher/assignments (Helper for class cohort selector)
const getTeacherAssignmentsForPredictions = async (req, res) => {
  try {
    const list = await TeacherAssignment.find({
      teacher: req.teacher._id,
      status: "Active",
    })
      .select("_id course department academicYear semester section subject")
      .lean();
    return res.status(200).json({ success: true, assignments: list });
  } catch {
    return res.status(500).json({ success: false, message: "Failed to load teacher assignments." });
  }
};

// POST /api/predictive/interventions/recommend (Teacher)
const recommendIntervention = async (req, res) => {
  try {
    const { studentId, subjectName = "", followUpDate = null } = req.body || {};
    if (!studentId || !mongoose.Types.ObjectId.isValid(studentId)) {
      return res.status(400).json({ success: false, message: "Valid studentId is required." });
    }
    const scope = await getAssignedStudentScopeForTeacher(req.teacher);
    if (!scope.studentIds.some((id) => String(id) === String(studentId))) {
      return res.status(403).json({ success: false, message: "Student is not assigned to you." });
    }
    const result = await predictiveService.createMlSuggestedIntervention(req.teacher, {
      studentId,
      subjectName,
      followUpDate,
    });
    if (!result.ok) return res.status(result.status).json({ success: false, message: result.message });
    return res.status(201).json({ success: true, intervention: result.intervention });
  } catch (error) {
    console.error("Recommend intervention error:", error);
    return res.status(500).json({ success: false, message: "Failed to create ML-assisted intervention." });
  }
};

// PATCH /api/predictive/interventions/:id/review (Teacher approves, modifies, or rejects)
const reviewSuggestedIntervention = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid intervention ID." });
    }
    const iv = await AcademicIntervention.findById(id);
    if (!iv || String(iv.teacher) !== String(req.teacher._id)) {
      return res.status(404).json({ success: false, message: "Intervention not found in your scope." });
    }
    const { reviewStatus, recommendedActions, teacherNotes, followUpScore, followUpAttendance } = req.body || {};
    if (reviewStatus && ["Approved", "Modified", "Rejected"].includes(reviewStatus)) {
      iv.reviewStatus = reviewStatus;
      if (reviewStatus === "Rejected") iv.status = "Resolved";
      else if (iv.status === "Open") iv.status = "In Progress";
    }
    if (Array.isArray(recommendedActions)) iv.recommendedActions = recommendedActions;
    if (teacherNotes !== undefined) iv.teacherNotes = String(teacherNotes).trim();
    if (followUpScore !== undefined || followUpAttendance !== undefined) {
      iv.outcomeMetrics = {
        ...(iv.outcomeMetrics || {}),
        followUpScore: followUpScore !== undefined ? Number(followUpScore) : iv.outcomeMetrics?.followUpScore,
        followUpAttendance:
          followUpAttendance !== undefined ? Number(followUpAttendance) : iv.outcomeMetrics?.followUpAttendance,
        evaluatedAt: new Date(),
      };
    }
    await iv.save();
    return res.status(200).json({ success: true, intervention: iv });
  } catch (error) {
    console.error("Review intervention error:", error);
    return res.status(500).json({ success: false, message: "Failed to review intervention." });
  }
};

module.exports = {
  getHealth,
  getStudentPrediction,
  getClassPrediction,
  getInstitutionPrediction,
  generatePrediction,
  whatIfPrediction,
  trainModels,
  getTrainingStatus,
  getModelMetrics,
  getTeacherAssignmentsForPredictions,
  recommendIntervention,
  reviewSuggestedIntervention,
};