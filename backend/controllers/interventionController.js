
const mongoose = require("mongoose");
const AcademicIntervention = require("../models/AcademicIntervention");
const { INTERVENTION_STATUSES } = require("../models/AcademicIntervention");
const Student = require("../models/Student");
const Subject = require("../models/Subject");
const {
  getAssignedStudentScopeForTeacher,
} = require("../services/performanceAnalyticsService");
const {
  assessAndPersistStudentRisk,
} = require("../services/riskAssessmentService");
const {
  dispatchInterventionCreatedNotifications,
  dispatchDueInterventionFollowUps,
} = require("../services/earlyWarningNotificationService");

const normalizeLower = (value) => String(value ?? "").trim().toLowerCase();

const escapeRegex = (value) =>
  String(value ?? "").trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const exactRegex = (value) => new RegExp(`^${escapeRegex(value)}$`, "i");

// POST /api/interventions (Teacher only)
const createIntervention = async (req, res) => {
  try {
    const teacher = req.teacher;
    const {
      studentId,
      subjectId = "",
      subjectName = "",
      identifiedConcern,
      riskIndicators = [],
      recommendedActions = [],
      teacherNotes = "",
      followUpDate = null,
    } = req.body || {};

    if (!studentId || !mongoose.Types.ObjectId.isValid(studentId)) {
      return res.status(400).json({
        success: false,
        message: "Valid student ObjectId is required.",
      });
    }

    if (!String(identifiedConcern || "").trim()) {
      return res.status(400).json({
        success: false,
        message: "Identified academic concern is required.",
      });
    }

    const student = await Student.findOne({
      _id: studentId,
      institutionCode: exactRegex(teacher.institutionCode),
      status: "Active",
    }).lean();

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Active student not found in your institution.",
      });
    }

    const scope = await getAssignedStudentScopeForTeacher(teacher);
    const isAssigned = scope.studentIds.some(
      (id) => String(id) === String(student._id)
    );
    if (!isAssigned) {
      return res.status(403).json({
        success: false,
        message: "You can only create interventions for students assigned to your classes.",
      });
    }

    let resolvedSubjectId = null;
    let resolvedSubjectName = String(subjectName || "").trim();

    if (subjectId && mongoose.Types.ObjectId.isValid(subjectId)) {
      const subj = await Subject.findOne({
        _id: subjectId,
        institutionCode: exactRegex(teacher.institutionCode),
      })
        .select("_id name")
        .lean();
      if (subj) {
        resolvedSubjectId = subj._id;
        resolvedSubjectName = resolvedSubjectName || subj.name;
      }
    }

    if (!resolvedSubjectName) {
      const assignedForStudent = scope.subjectNamesByStudentId.get(String(student._id)) || [];
      resolvedSubjectName = assignedForStudent[0] || "General Academic Support";
    }

    let parsedFollowUp = null;
    if (followUpDate) {
      const d = new Date(followUpDate);
      if (Number.isNaN(d.getTime())) {
        return res.status(400).json({
          success: false,
          message: "Invalid follow-up date.",
        });
      }
      parsedFollowUp = d;
    }

    let finalRiskIndicators = Array.isArray(riskIndicators)
      ? riskIndicators.map((x) => String(x).trim()).filter(Boolean)
      : [];

    if (finalRiskIndicators.length === 0) {
      const evalOutcome = await assessAndPersistStudentRisk(
        student._id,
        teacher.institutionCode
      );
      if (evalOutcome?.riskAssessment?.reasons?.length) {
        finalRiskIndicators = evalOutcome.riskAssessment.reasons.map(
          (r) => r.description
        );
      }
    }

    const teacherName = `${teacher.firstName || ""} ${teacher.lastName || ""}`.trim();

    const intervention = await AcademicIntervention.create({
      student: student._id,
      studentId: student.studentId,
      teacher: teacher._id,
      teacherId: teacher.teacherId,
      institutionCode: String(teacher.institutionCode).trim().toUpperCase(),
      subject: resolvedSubjectId,
      subjectName: resolvedSubjectName,
      identifiedConcern: String(identifiedConcern).trim(),
      riskIndicators: finalRiskIndicators,
      recommendedActions: Array.isArray(recommendedActions)
        ? recommendedActions.map((x) => String(x).trim()).filter(Boolean)
        : String(recommendedActions || "")
            .split("\n")
            .map((x) => x.trim())
            .filter(Boolean),
      teacherNotes: String(teacherNotes || "").trim(),
      followUpDate: parsedFollowUp,
      status: "Open",
      progressUpdates: [
        {
          note: "Academic support plan created.",
          statusAtUpdate: "Open",
          updatedBy: teacher._id,
          updatedByRole: "teacher",
          updatedByName: teacherName,
          updatedAt: new Date(),
        },
      ],
    });

    await dispatchInterventionCreatedNotifications({
      intervention,
      student,
      teacher,
    });

    const populated = await AcademicIntervention.findById(intervention._id)
      .populate("student", "studentId firstName lastName course semester section")
      .populate("teacher", "teacherId firstName lastName")
      .lean();

    return res.status(201).json({
      success: true,
      message: "Academic intervention created successfully.",
      intervention: populated || intervention,
    });
  } catch (error) {
    console.error("Create intervention error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to create academic intervention.",
    });
  }
};

// GET /api/interventions (Teacher, Student, Parent, Admin)
const getInterventions = async (req, res) => {
  try {
    const user = req.analyticsUser;
    const { status = "all", studentId = "" } = req.query;

    const filter = {};
    if (user.institutionCode) {
      filter.institutionCode = exactRegex(user.institutionCode);
    }

    if (user.role === "teacher") {
      filter.teacher = user.objectId;
    } else if (user.role === "student") {
      filter.student = user.objectId;
    } else if (user.role === "parent") {
      if (!user.studentObjectId) {
        return res.status(200).json({ success: true, count: 0, interventions: [] });
      }
      filter.student = user.studentObjectId;
    } else if (user.role === "admin" && req.query.institutionCode && !user.institutionCode) {
      filter.institutionCode = exactRegex(req.query.institutionCode);
    }

    if (studentId) {
      if (!mongoose.Types.ObjectId.isValid(studentId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid studentId filter.",
        });
      }
      if (user.role === "student" && String(studentId) !== String(user.objectId)) {
        return res.status(403).json({ success: false, message: "Access denied." });
      }
      if (
        user.role === "parent" &&
        String(studentId) !== String(user.studentObjectId)
      ) {
        return res.status(403).json({ success: false, message: "Access denied." });
      }
      filter.student = new mongoose.Types.ObjectId(studentId);
    }

    if (status && status !== "all" && INTERVENTION_STATUSES.includes(status)) {
      filter.status = status;
    }

    const interventions = await AcademicIntervention.find(filter)
      .populate("student", "studentId firstName lastName course department semester section")
      .populate("teacher", "teacherId firstName lastName department")
      .sort({ createdAt: -1 })
      .lean();

    // Opportunistic deduplicated reminder check for due follow-ups when teacher views list
    if (user.role === "teacher" && interventions.length > 0) {
      dispatchDueInterventionFollowUps(interventions).catch(() => {});
    }

    return res.status(200).json({
      success: true,
      count: interventions.length,
      interventions,
    });
  } catch (error) {
    console.error("Get interventions error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load interventions.",
    });
  }
};

// PATCH /api/interventions/:id (Teacher owner or Admin)
const updateIntervention = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid intervention ID.",
      });
    }

    const user = req.analyticsUser;
    if (!["teacher", "admin"].includes(user.role)) {
      return res.status(403).json({
        success: false,
        message: "Only teachers or administrators can update interventions.",
      });
    }

    const intervention = await AcademicIntervention.findById(id);
    if (!intervention) {
      return res.status(404).json({
        success: false,
        message: "Intervention not found.",
      });
    }

    if (
      user.institutionCode &&
      normalizeLower(intervention.institutionCode) !== normalizeLower(user.institutionCode)
    ) {
      return res.status(403).json({
        success: false,
        message: "Access denied outside your institution.",
      });
    }

    if (
      user.role === "teacher" &&
      String(intervention.teacher) !== String(user.objectId)
    ) {
      return res.status(403).json({
        success: false,
        message: "You can only update interventions you created.",
      });
    }

    const {
      status,
      teacherNotes,
      followUpDate,
      recommendedActions,
      progressNote,
    } = req.body || {};

    if (status !== undefined) {
      if (!INTERVENTION_STATUSES.includes(status)) {
        return res.status(400).json({
          success: false,
          message: `Status must be one of: ${INTERVENTION_STATUSES.join(", ")}.`,
        });
      }
      intervention.status = status;
      if (status === "Resolved" && !intervention.resolvedAt) {
        intervention.resolvedAt = new Date();
      }
    }

    if (teacherNotes !== undefined) {
      intervention.teacherNotes = String(teacherNotes).trim();
    }

    if (followUpDate !== undefined) {
      if (!followUpDate) {
        intervention.followUpDate = null;
      } else {
        const d = new Date(followUpDate);
        if (Number.isNaN(d.getTime())) {
          return res.status(400).json({
            success: false,
            message: "Invalid follow-up date.",
          });
        }
        intervention.followUpDate = d;
      }
    }

    if (recommendedActions !== undefined) {
      intervention.recommendedActions = Array.isArray(recommendedActions)
        ? recommendedActions.map((x) => String(x).trim()).filter(Boolean)
        : String(recommendedActions)
            .split("\n")
            .map((x) => x.trim())
            .filter(Boolean);
    }

    const cleanProgressNote = String(progressNote || "").trim();
    if (cleanProgressNote || status !== undefined) {
      intervention.progressUpdates.push({
        note: cleanProgressNote || `Status updated to ${intervention.status}.`,
        statusAtUpdate: intervention.status,
        updatedBy: user.objectId,
        updatedByRole: user.role,
        updatedByName: user.name,
        updatedAt: new Date(),
      });
    }

    await intervention.save();

    const updated = await AcademicIntervention.findById(intervention._id)
      .populate("student", "studentId firstName lastName course department semester section")
      .populate("teacher", "teacherId firstName lastName department")
      .lean();

    return res.status(200).json({
      success: true,
      message: "Intervention updated successfully.",
      intervention: updated,
    });
  } catch (error) {
    console.error("Update intervention error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update intervention.",
    });
  }
};

module.exports = {
  createIntervention,
  getInterventions,
  updateIntervention,
};
