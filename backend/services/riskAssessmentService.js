
const AnalyticsSettings = require("../models/AnalyticsSettings");
const StudentRiskAssessment = require("../models/StudentRiskAssessment");
const StudentPerformance = require("../models/StudentPerformance");
const { getStudentFullAnalytics } = require("./performanceAnalyticsService");

const normalizeInstitution = (code) =>
  String(code || "GLOBAL").trim().toUpperCase() || "GLOBAL";

const getAnalyticsSettings = async (institutionCode) => {
  const code = normalizeInstitution(institutionCode);
  let settings = await AnalyticsSettings.findOne({ institutionCode: code }).lean();
  if (!settings && code !== "GLOBAL") {
    settings = await AnalyticsSettings.findOne({ institutionCode: "GLOBAL" }).lean();
  }
  if (!settings) {
    settings = {
      institutionCode: code,
      attendanceThresholds: { lowRiskMin: 85, moderateRiskMin: 75 },
      marksThresholds: { lowRiskMin: 75, moderateRiskMin: 50 },
      assignmentThresholds: { lowRiskMin: 80, moderateRiskMin: 60 },
      earlyWarningRules: {
        repeatedMissedAssignmentsThreshold: 2,
        performanceDeclineDelta: 15,
        considerApprovedLeaveInAttendance: true,
      },
    };
  }
  return settings;
};

const evaluateStudentRiskFromAnalytics = (analytics, settings) => {
  const attCfg = settings.attendanceThresholds || { lowRiskMin: 85, moderateRiskMin: 75 };
  const marksCfg = settings.marksThresholds || { lowRiskMin: 75, moderateRiskMin: 50 };
  const asgCfg = settings.assignmentThresholds || { lowRiskMin: 80, moderateRiskMin: 60 };
  const rules = settings.earlyWarningRules || {
    repeatedMissedAssignmentsThreshold: 2,
    performanceDeclineDelta: 15,
    considerApprovedLeaveInAttendance: true,
  };

  const reasons = [];
  const riskLevelsDetected = [];
  let weightedPenalty = 0;
  let activeWeight = 0;

  // 1. Attendance evaluation (only if attendance data exists)
  if (analytics.attendance.hasData) {
    activeWeight += 0.4;
    const attPct = rules.considerApprovedLeaveInAttendance
      ? analytics.attendance.effectivePercentage
      : analytics.attendance.rawPercentage;

    if (attPct < attCfg.moderateRiskMin) {
      riskLevelsDetected.push("high");
      weightedPenalty += 0.4;
      reasons.push({
        category: "attendance",
        description: `Attendance is ${attPct}% (below the ${attCfg.moderateRiskMin}% support threshold).`,
        weight: 0.4,
      });
    } else if (attPct < attCfg.lowRiskMin) {
      riskLevelsDetected.push("moderate");
      weightedPenalty += 0.22;
      reasons.push({
        category: "attendance",
        description: `Attendance is ${attPct}% (between ${attCfg.moderateRiskMin}% and ${attCfg.lowRiskMin}%).`,
        weight: 0.22,
      });
    }
  }

  // 2. Academic marks evaluation (only if graded results exist)
  if (analytics.academics.hasData) {
    activeWeight += 0.35;
    const avgMarks = analytics.academics.averagePercentage;

    if (avgMarks < marksCfg.moderateRiskMin) {
      riskLevelsDetected.push("high");
      weightedPenalty += 0.35;
      reasons.push({
        category: "grades",
        description: `Academic average is ${avgMarks}% (below ${marksCfg.moderateRiskMin}%).`,
        weight: 0.35,
      });
    } else if (avgMarks < marksCfg.lowRiskMin) {
      riskLevelsDetected.push("moderate");
      weightedPenalty += 0.18;
      reasons.push({
        category: "grades",
        description: `Academic average is ${avgMarks}% (between ${marksCfg.moderateRiskMin}% and ${marksCfg.lowRiskMin}%).`,
        weight: 0.18,
      });
    }

    if (
      analytics.academics.improvementTrend === "declining" &&
      Math.abs(analytics.academics.improvementDelta) >=
        (rules.performanceDeclineDelta || 15)
    ) {
      riskLevelsDetected.push("high");
      weightedPenalty += 0.15;
      reasons.push({
        category: "grades",
        description: `Recent evaluation scores declined by ${Math.abs(
          analytics.academics.improvementDelta
        )} percentage points.`,
        weight: 0.15,
      });
    }
  }

  // 3. Assignment completion evaluation (only if assignments exist)
  if (analytics.assignments.hasData) {
    activeWeight += 0.25;
    const compRate = analytics.assignments.completionRate;

    if (compRate < asgCfg.moderateRiskMin) {
      riskLevelsDetected.push("high");
      weightedPenalty += 0.25;
      reasons.push({
        category: "assignments",
        description: `Assignment completion is ${compRate}% (below ${asgCfg.moderateRiskMin}%).`,
        weight: 0.25,
      });
    } else if (compRate < asgCfg.lowRiskMin) {
      riskLevelsDetected.push("moderate");
      weightedPenalty += 0.14;
      reasons.push({
        category: "assignments",
        description: `Assignment completion is ${compRate}% (between ${asgCfg.moderateRiskMin}% and ${asgCfg.lowRiskMin}%).`,
        weight: 0.14,
      });
    }

    if (
      analytics.assignments.overduePending >=
      (rules.repeatedMissedAssignmentsThreshold || 2)
    ) {
      riskLevelsDetected.push("high");
      weightedPenalty += 0.15;
      reasons.push({
        category: "assignments",
        description: `${analytics.assignments.overduePending} overdue assignments remain unsubmitted.`,
        weight: 0.15,
      });
    }
  }

  const availableCount = [
    analytics.attendance.hasData,
    analytics.academics.hasData,
    analytics.assignments.hasData,
  ].filter(Boolean).length;

  const dataStatus =
    availableCount === 0
      ? "insufficient_data"
      : availableCount < 3
        ? "partial"
        : "available";

  // Highest applicable risk indicator rule
  let riskLevel = "low";
  if (availableCount === 0) {
    riskLevel = "insufficient_data";
  } else if (riskLevelsDetected.includes("high")) {
    riskLevel = "high";
  } else if (riskLevelsDetected.includes("moderate")) {
    riskLevel = "moderate";
  }

  const riskScore =
    activeWeight > 0
      ? Number(Math.min(1, weightedPenalty / activeWeight).toFixed(2))
      : 0;

  let explanation = "";
  if (riskLevel === "insufficient_data") {
    explanation =
      "No attendance, academic marks, or assignment records are available yet. Missing records are not treated as poor performance.";
  } else if (riskLevel === "high") {
    explanation =
      "Supportive early warning: one or more academic indicators are below the institution's target support range. Proactive guidance is recommended.";
  } else if (riskLevel === "moderate") {
    explanation =
      "Moderate support suggested: key academic indicators are near the target threshold. Regular check-ins will help keep progress steady.";
  } else {
    explanation =
      "Healthy academic standing across all available records.";
  }

  const recommendations = buildDeterministicActionList(riskLevel, reasons, analytics);

  return {
    riskLevel,
    riskScore,
    dataStatus,
    dataAvailability: {
      attendance: analytics.attendance.hasData,
      grades: analytics.academics.hasData,
      assignments: analytics.assignments.hasData,
    },
    reasons,
    latestAttendancePercentage: analytics.attendance.rawPercentage,
    effectiveAttendancePercentage: analytics.attendance.effectivePercentage,
    avgGrade: analytics.academics.averagePercentage,
    assignmentCompletionRate: analytics.assignments.completionRate,
    pendingAssignments: analytics.assignments.pending,
    completedAssignments: analytics.assignments.submitted,
    assessmentCount: analytics.academics.totalEvaluations,
    thresholdSnapshot: {
      attendanceThresholds: attCfg,
      marksThresholds: marksCfg,
      assignmentThresholds: asgCfg,
      earlyWarningRules: rules,
    },
    aiGenerated: false,
    aiExplanation: explanation,
    recommendations,
  };
};

const buildDeterministicActionList = (riskLevel, reasons, analytics) => {
  if (riskLevel === "insufficient_data") {
    return [
      {
        priority: "low",
        action: "Continue recording regular class attendance and assignment submissions to build baseline analytics.",
        responsible: "teacher",
      },
    ];
  }

  const actions = [];
  const cats = new Set(reasons.map((r) => r.category));

  if (cats.has("attendance")) {
    actions.push({
      priority: riskLevel === "high" ? "high" : "medium",
      action:
        "Review attendance consistency and address barriers to class participation with supportive check-ins.",
      responsible: "teacher",
    });
    actions.push({
      priority: riskLevel === "high" ? "high" : "medium",
      action:
        "Coordinate a consistent daily attendance routine and submit leave requests in advance when absence is unavoidable.",
      responsible: "parent",
    });
  }

  if (cats.has("grades")) {
    const weakSubj = analytics.subjectWisePerformance
      .filter((s) => s.averageMarksPercentage !== null && s.averageMarksPercentage < 75)
      .map((s) => s.subject)
      .slice(0, 3);
    actions.push({
      priority: riskLevel === "high" ? "high" : "medium",
      action: weakSubj.length
        ? `Arrange guided practice and doubt-clearing sessions in ${weakSubj.join(", ")}.`
        : "Provide structured revision guides and targeted practice feedback.",
      responsible: "teacher",
    });
  }

  if (cats.has("assignments")) {
    actions.push({
      priority: riskLevel === "high" ? "high" : "medium",
      action: `Break down the ${analytics.assignments.pending} pending assignment(s) into small daily milestones.`,
      responsible: "student",
    });
  }

  if (actions.length === 0) {
    actions.push({
      priority: "low",
      action: "Maintain current study rhythm and review upcoming assignment deadlines each week.",
      responsible: "student",
    });
  }

  return actions;
};

/**
 * Assess and persist risk + performance snapshot for a student.
 */
const assessAndPersistStudentRisk = async (studentId, institutionCode = "") => {
  const settings = await getAnalyticsSettings(institutionCode);
  const considerApprovedLeave =
    settings.earlyWarningRules?.considerApprovedLeaveInAttendance !== false;

  const analytics = await getStudentFullAnalytics(studentId, {
    considerApprovedLeave,
  });
  if (!analytics) return null;

  const resolvedInst = normalizeInstitution(
    institutionCode || analytics.studentInfo.institutionCode
  );

  // Re-fetch institution-specific settings if initial call didn't have institutionCode
  const effectiveSettings =
    !institutionCode && resolvedInst !== "GLOBAL"
      ? await getAnalyticsSettings(resolvedInst)
      : settings;

  const evaluation = evaluateStudentRiskFromAnalytics(analytics, effectiveSettings);

  const previousRiskDoc = await StudentRiskAssessment.findOne({
    student: studentId,
  })
    .select("riskLevel riskScore")
    .lean();

  const updatedRisk = await StudentRiskAssessment.findOneAndUpdate(
    { student: studentId },
    {
      student: studentId,
      studentId: analytics.studentInfo.studentId,
      institutionCode: resolvedInst,
      ...evaluation,
      assessedAt: new Date(),
    },
    { upsert: true, returnDocument: "after", runValidators: true }
  ).lean();

  await StudentPerformance.findOneAndUpdate(
    { student: studentId },
    {
      student: studentId,
      studentId: analytics.studentInfo.studentId,
      institutionCode: resolvedInst,
      attendanceSummary: {
        rawPercentage: analytics.attendance.rawPercentage,
        effectivePercentage: analytics.attendance.effectivePercentage,
        totalSessions: analytics.attendance.totalSessions,
        presentCount: analytics.attendance.presentCount,
        lateCount: analytics.attendance.lateCount,
        absentCount: analytics.attendance.absentCount,
        excusedByLeaveCount: analytics.attendance.excusedAbsentByApprovedLeave,
        hasData: analytics.attendance.hasData,
      },
      academicSummary: {
        averagePercentage: analytics.academics.averagePercentage,
        totalEvaluations: analytics.academics.totalEvaluations,
        examResultsCount: analytics.academics.examResultsCount,
        assignmentResultsCount: analytics.academics.assignmentResultsCount,
        improvementTrend: analytics.academics.improvementTrend,
        improvementDelta: analytics.academics.improvementDelta,
        hasData: analytics.academics.hasData,
      },
      assignmentSummary: {
        totalEligible: analytics.assignments.total,
        submitted: analytics.assignments.submitted,
        pending: analytics.assignments.pending,
        overduePending: analytics.assignments.overduePending,
        lateSubmissions: analytics.assignments.lateSubmissions,
        completionRate: analytics.assignments.completionRate,
        averageGradePercentage: analytics.assignments.averageGradePercentage,
        hasData: analytics.assignments.hasData,
      },
      leaveSummary: {
        approvedCount: analytics.leaves.approvedCount,
        pendingCount: analytics.leaves.pendingCount,
        approvedDays: analytics.leaves.approvedDays,
      },
      riskSnapshot: {
        riskLevel: evaluation.riskLevel,
        riskScore: evaluation.riskScore,
        reasons: evaluation.reasons.map((r) => r.description),
      },
      calculatedAt: new Date(),
    },
    { upsert: true, returnDocument: "after" }
  );

  return {
    analytics,
    riskAssessment: updatedRisk,
    previousRiskLevel: previousRiskDoc?.riskLevel || null,
    settings: effectiveSettings,
  };
};

module.exports = {
  getAnalyticsSettings,
  evaluateStudentRiskFromAnalytics,
  assessAndPersistStudentRisk,
};
