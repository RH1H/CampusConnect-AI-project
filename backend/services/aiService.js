/**
 * AI Analytics Service Abstraction
 *
 * Provides analytics for student performance analysis, risk detection,
 * progress summaries, and recommendations.
 *
 * Currently uses explainable rule-based analytics and clearly marks
 * whether an external LLM provider or rule-based fallback produced the result.
 */

const Student = require("../models/Student");
const Attendance = require("../models/Attendance");
const Submission = require("../models/Submission");
const Result = require("../models/Result");
const Assignment = require("../models/Assignment");
const Subject = require("../models/Subject");
const StudentRiskAssessment = require("../models/StudentRiskAssessment");

const AI_CONFIG = {
  apiKey: process.env.AI_API_KEY || "",
  endpoint: process.env.AI_API_ENDPOINT || "",
  provider: process.env.AI_PROVIDER || "rule-based",
  enabled: !!(process.env.AI_API_KEY && process.env.AI_API_ENDPOINT),
  demoMode: process.env.AI_DEMO_MODE === "true",
};

const escapeRegex = (value) =>
  String(value ?? "").trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const exactRegex = (value) => new RegExp(`^${escapeRegex(value)}$`, "i");

const hasSchemaPath = (Model, path) => Boolean(Model?.schema?.path(path));

/**
 * Detailed student attendance breakdown
 * @param {ObjectId|string} studentId
 * @param {string} [institutionCode]
 * @returns {Promise<Object>}
 */
const getAttendanceStats = async (studentId, institutionCode) => {
  if (!studentId) {
    return {
      percentage: 0,
      totalSessions: 0,
      presentCount: 0,
      absentCount: 0,
      lateCount: 0,
      hasData: false,
    };
  }

  const query = {
    "records.student": studentId,
  };

  if (institutionCode) {
    query.institutionCode = exactRegex(institutionCode);
  }

  const attendanceDocs = await Attendance.find(query)
    .select("records.student records.status date assignment course section")
    .lean();

  if (!attendanceDocs || attendanceDocs.length === 0) {
    return {
      percentage: 0,
      totalSessions: 0,
      presentCount: 0,
      absentCount: 0,
      lateCount: 0,
      hasData: false,
    };
  }

  let totalSessions = 0;
  let presentCount = 0;
  let absentCount = 0;
  let lateCount = 0;

  const targetId = String(studentId);

  for (const doc of attendanceDocs) {
    const studentRecord = doc.records?.find(
      (r) => r?.student && String(r.student) === targetId
    );

    if (!studentRecord) {
      continue;
    }

    totalSessions += 1;
    if (studentRecord.status === "Present") {
      presentCount += 1;
    } else if (studentRecord.status === "Absent") {
      absentCount += 1;
    } else if (studentRecord.status === "Late") {
      lateCount += 1;
    }
  }

  const percentage =
    totalSessions > 0 ? Number(((presentCount / totalSessions) * 100).toFixed(2)) : 0;

  return {
    percentage,
    totalSessions,
    presentCount,
    absentCount,
    lateCount,
    hasData: totalSessions > 0,
  };
};

/**
 * Calculate student attendance percentage
 * @param {ObjectId|string} studentId
 * @param {string} [institutionCode]
 * @returns {Promise<number>}
 */
const calculateAttendancePercentage = async (studentId, institutionCode) => {
  const stats = await getAttendanceStats(studentId, institutionCode);
  return stats.percentage;
};

/**
 * Get student academic performance
 * @param {ObjectId|string} studentId
 * @param {string} [institutionCode]
 * @returns {Promise<Object>}
 */
const getStudentPerformance = async (studentId, institutionCode) => {
  if (!studentId) {
    return {
      avgPercentage: 0,
      totalAssessments: 0,
      grades: {},
      hasData: false,
    };
  }

  const query = { student: studentId };
  if (institutionCode) {
    query.institutionCode = exactRegex(institutionCode);
  }

  const results = await Result.find(query)
    .select("marksObtained maxMarks percentage grade examDate assessment subject")
    .sort({ examDate: -1, createdAt: -1 })
    .lean();

  if (!results || results.length === 0) {
    return {
      avgPercentage: 0,
      totalAssessments: 0,
      grades: {},
      hasData: false,
    };
  }

  const avgPercentage =
    results.reduce((sum, r) => sum + Number(r.percentage || 0), 0) / results.length;

  const grades = {};
  for (const r of results) {
    const grade = r.grade || "Unknown";
    grades[grade] = (grades[grade] || 0) + 1;
  }

  return {
    avgPercentage: Number(avgPercentage.toFixed(2)),
    totalAssessments: results.length,
    grades,
    latestResult: results[0],
    hasData: true,
  };
};

/**
 * Get student assignment completion stats scoped strictly to eligible assignments
 * @param {ObjectId|string} studentId
 * @param {string} [institutionCode]
 * @param {Object} [studentDoc]
 * @returns {Promise<Object>}
 */
const getAssignmentStats = async (studentId, institutionCode, studentDoc = null) => {
  const student =
    studentDoc ||
    (await Student.findById(studentId)
      .select(
        "institutionCode course department academicYear semester section selectedSubjects"
      )
      .lean());

  if (!student) {
    return {
      total: 0,
      submitted: 0,
      pending: 0,
      completionRate: 0,
      hasData: false,
    };
  }

  const resolvedInstitution = institutionCode || student.institutionCode;
  const assignmentQuery = {};

  if (resolvedInstitution && hasSchemaPath(Assignment, "institutionCode")) {
    assignmentQuery.institutionCode = exactRegex(resolvedInstitution);
  }
  if (student.course && hasSchemaPath(Assignment, "course")) {
    assignmentQuery.course = exactRegex(student.course);
  }
  if (student.academicYear && hasSchemaPath(Assignment, "academicYear")) {
    assignmentQuery.academicYear = exactRegex(student.academicYear);
  }
  if (student.semester && hasSchemaPath(Assignment, "semester")) {
    assignmentQuery.semester = exactRegex(student.semester);
  }
  if (student.section && hasSchemaPath(Assignment, "section")) {
    assignmentQuery.section = exactRegex(student.section);
  }
  if (hasSchemaPath(Assignment, "status")) {
    assignmentQuery.status = { $ne: "Archived" };
  }

  // Scope by subject if student has selected subjects and Assignment tracks subject
  const selectedIds = Array.isArray(student.selectedSubjects)
    ? student.selectedSubjects
    : [];

  if (selectedIds.length > 0 && hasSchemaPath(Assignment, "subject")) {
    const subjectFieldInstance = Assignment.schema.path("subject")?.instance;
    if (subjectFieldInstance === "ObjectId" || subjectFieldInstance === "ObjectID") {
      assignmentQuery.subject = { $in: selectedIds };
    } else if (subjectFieldInstance === "String") {
      const subjectDocs = await Subject.find({ _id: { $in: selectedIds } })
        .select("name")
        .lean();
      const subjectNames = subjectDocs.map((s) => s.name).filter(Boolean);
      if (subjectNames.length > 0) {
        assignmentQuery.subject = {
          $in: subjectNames.map((name) => exactRegex(name)),
        };
      }
    }
  } else if (student.department && hasSchemaPath(Assignment, "department")) {
    assignmentQuery.department = exactRegex(student.department);
  }

  const assignments = await Assignment.find(assignmentQuery)
    .select("_id submissionDeadline")
    .lean();

  const totalAssignments = assignments.length;

  if (totalAssignments === 0) {
    return {
      total: 0,
      submitted: 0,
      pending: 0,
      completionRate: 0,
      hasData: false,
    };
  }

  const assignmentIds = assignments.map((a) => a._id);
  const submissionAssignmentField = hasSchemaPath(Submission, "assignment")
    ? "assignment"
    : hasSchemaPath(Submission, "assignmentId")
      ? "assignmentId"
      : null;

  const submissionQuery = { student: studentId };
  if (submissionAssignmentField) {
    submissionQuery[submissionAssignmentField] = { $in: assignmentIds };
  }

  const submissions = await Submission.find(submissionQuery)
    .select(
      `${submissionAssignmentField || ""} submittedAt submittedFile status`.trim()
    )
    .lean();

  const submittedAssignmentIds = new Set();
  let fallbackCount = 0;

  for (const s of submissions) {
    const isSubmitted = Boolean(
      s.submittedAt ||
        s.submittedFile ||
        (s.status && !["Pending", "Not Submitted"].includes(s.status))
    );
    if (!isSubmitted) continue;

    const linkedId = submissionAssignmentField ? s[submissionAssignmentField] : null;
    if (linkedId) {
      submittedAssignmentIds.add(String(linkedId));
    } else {
      fallbackCount += 1;
    }
  }

  const submittedCount = submissionAssignmentField
    ? submittedAssignmentIds.size
    : Math.min(totalAssignments, fallbackCount);

  const pendingCount = Math.max(0, totalAssignments - submittedCount);
  const completionRate = Number(
    ((submittedCount / totalAssignments) * 100).toFixed(2)
  );

  return {
    total: totalAssignments,
    submitted: submittedCount,
    pending: pendingCount,
    completionRate,
    hasData: true,
  };
};

/**
 * Generate human-readable risk explanation
 */
const generateRiskExplanation = (
  riskLevel,
  attendance,
  avgGrade,
  assignmentCompletion,
  availability = {}
) => {
  const {
    hasAttendance = true,
    hasGrades = true,
    hasAssignments = true,
    insufficientData = false,
  } = availability;

  if (insufficientData) {
    return "Insufficient attendance, exam, and assignment data available yet to evaluate academic risk.";
  }

  const parts = [];
  if (hasAttendance) parts.push(`${attendance.toFixed(1)}% attendance`);
  if (hasGrades) parts.push(`an average grade of ${avgGrade.toFixed(1)}%`);
  if (hasAssignments) {
    parts.push(`${(assignmentCompletion || 0).toFixed(1)}% assignment completion`);
  }

  const summaryMetrics = parts.join(", ");

  if (riskLevel === "high") {
    return `Rule-based analysis indicates high risk based on ${summaryMetrics}. Immediate intervention is recommended.`;
  }
  if (riskLevel === "medium") {
    return `Rule-based analysis indicates moderate risk based on ${summaryMetrics}. Regular monitoring is recommended.`;
  }
  return `Rule-based analysis indicates healthy standing based on ${summaryMetrics}.`;
};

/**
 * Generate actionable recommendations based on actual risk factors
 */
const generateRecommendations = (riskLevel, reasons = [], insufficientData = false) => {
  if (insufficientData) {
    return [
      {
        priority: "low",
        action:
          "Collect initial attendance, assignment, and assessment records before triggering interventions.",
        responsible: "teacher",
      },
    ];
  }

  const recommendations = [];
  const categories = new Set(reasons.map((r) => r.category));

  if (categories.has("attendance")) {
    recommendations.push({
      priority: riskLevel === "high" ? "high" : "medium",
      action:
        "Follow up with the student and parent regarding missed classes and create an attendance recovery plan.",
      responsible: "teacher",
    });
  }

  if (categories.has("grades")) {
    recommendations.push({
      priority: riskLevel === "high" ? "high" : "medium",
      action:
        "Provide targeted practice materials or remedial review sessions for lower-scoring subjects.",
      responsible: "teacher",
    });
  }

  if (categories.has("assignments")) {
    recommendations.push({
      priority: riskLevel === "high" ? "high" : "medium",
      action: "Set a 3-day milestone checklist to complete pending assignments.",
      responsible: "student",
    });
  }

  if (riskLevel === "high") {
    recommendations.push({
      priority: "high",
      action: "Schedule a parent-teacher meeting to coordinate support at home and school.",
      responsible: "parent",
    });
  } else if (recommendations.length === 0) {
    recommendations.push(
      {
        priority: "low",
        action: "Continue current study habits and regular class attendance.",
        responsible: "student",
      },
      {
        priority: "low",
        action: "Monitor upcoming assessments and assignment deadlines.",
        responsible: "parent",
      }
    );
  }

  return recommendations;
};

/**
 * Assess student risk level using rule-based analytics over available data only
 * @param {ObjectId|string} studentId
 * @param {string} [institutionCode]
 * @returns {Promise<Object|null>}
 */
const assessStudentRisk = async (studentId, institutionCode) => {
  const student = await Student.findById(studentId).lean();
  if (!student) return null;

  const resolvedInstitution = institutionCode || student.institutionCode;

  const [attendanceStats, performance, assignmentStats] = await Promise.all([
    getAttendanceStats(studentId, resolvedInstitution),
    getStudentPerformance(studentId, resolvedInstitution),
    getAssignmentStats(studentId, resolvedInstitution, student),
  ]);

  let weightedPenalty = 0;
  let activeWeight = 0;
  const reasons = [];

  if (attendanceStats.hasData) {
    activeWeight += 0.4;
    if (attendanceStats.percentage < 50) {
      weightedPenalty += 0.4;
      reasons.push({
        category: "attendance",
        description: `Low attendance at ${attendanceStats.percentage.toFixed(1)}% (${attendanceStats.presentCount}/${attendanceStats.totalSessions} sessions)`,
        weight: 0.4,
      });
    } else if (attendanceStats.percentage < 75) {
      weightedPenalty += 0.25;
      reasons.push({
        category: "attendance",
        description: `Attendance below 75% threshold at ${attendanceStats.percentage.toFixed(1)}%`,
        weight: 0.25,
      });
    }
  }

  if (performance.hasData) {
    activeWeight += 0.35;
    if (performance.avgPercentage < 50) {
      weightedPenalty += 0.35;
      reasons.push({
        category: "grades",
        description: `Low average grade: ${performance.avgPercentage.toFixed(1)}%`,
        weight: 0.35,
      });
    } else if (performance.avgPercentage < 75) {
      weightedPenalty += 0.15;
      reasons.push({
        category: "grades",
        description: `Moderate average grade: ${performance.avgPercentage.toFixed(1)}%`,
        weight: 0.15,
      });
    }
  }

  if (assignmentStats.hasData) {
    activeWeight += 0.25;
    if (assignmentStats.completionRate < 50) {
      weightedPenalty += 0.25;
      reasons.push({
        category: "assignments",
        description: `Low assignment completion: ${assignmentStats.completionRate.toFixed(1)}%`,
        weight: 0.25,
      });
    } else if (assignmentStats.pending > 3) {
      weightedPenalty += 0.1;
      reasons.push({
        category: "assignments",
        description: `${assignmentStats.pending} pending assignments`,
        weight: 0.1,
      });
    }
  }

  const insufficientData = activeWeight === 0;
  const normalizedRiskScore =
    activeWeight > 0 ? Number((weightedPenalty / activeWeight).toFixed(2)) : 0;

  let riskLevel = "low";
  if (insufficientData) {
    const allowedLevels =
      StudentRiskAssessment?.schema?.path("riskLevel")?.enumValues || [];
    riskLevel = allowedLevels.includes("insufficient_data")
      ? "insufficient_data"
      : "low";
  } else if (normalizedRiskScore >= 0.7) {
    riskLevel = "high";
  } else if (normalizedRiskScore >= 0.4) {
    riskLevel = "medium";
  }

  const explanation = generateRiskExplanation(
    riskLevel,
    attendanceStats.percentage,
    performance.avgPercentage,
    assignmentStats.completionRate,
    {
      hasAttendance: attendanceStats.hasData,
      hasGrades: performance.hasData,
      hasAssignments: assignmentStats.hasData,
      insufficientData,
    }
  );

  const recommendations = generateRecommendations(
    riskLevel,
    reasons,
    insufficientData
  );

  return {
    student: studentId,
    studentId: student.studentId,
    institutionCode: resolvedInstitution,
    riskLevel,
    riskScore: normalizedRiskScore,
    dataStatus: insufficientData ? "insufficient_data" : "available",
    insufficientData,
    dataAvailability: {
      attendance: attendanceStats.hasData,
      grades: performance.hasData,
      assignments: assignmentStats.hasData,
    },
    reasons,
    latestAttendancePercentage: Number(attendanceStats.percentage.toFixed(1)),
    avgGrade: Number(performance.avgPercentage.toFixed(1)),
    pendingAssignments: assignmentStats.pending,
    completedAssignments: assignmentStats.submitted,
    totalAssignments: assignmentStats.total,
    analysisType: "rule-based",
    aiGenerated: false,
    aiExplanation: explanation,
    recommendations,
  };
};

/**
 * Generate progress summary for parent and teacher portals
 * @param {ObjectId|string} studentId
 * @param {string} [institutionCode]
 * @returns {Promise<Object|null>}
 */
const generateProgressSummary = async (studentId, institutionCode) => {
  const student = await Student.findById(studentId).lean();
  if (!student) return null;

  const resolvedInstitution = institutionCode || student.institutionCode;

  const [attendanceStats, performance, assignmentStats, riskData, subjectPerformance] =
    await Promise.all([
      getAttendanceStats(studentId, resolvedInstitution),
      getStudentPerformance(studentId, resolvedInstitution),
      getAssignmentStats(studentId, resolvedInstitution, student),
      assessStudentRisk(studentId, resolvedInstitution),
      Result.find({
        student: studentId,
        ...(resolvedInstitution
          ? { institutionCode: exactRegex(resolvedInstitution) }
          : {}),
      })
        .select("percentage subject grade")
        .lean(),
    ]);

  const subjectStats = {};
  for (const r of subjectPerformance) {
    const subject = r.subject || "General";
    if (!subjectStats[subject]) {
      subjectStats[subject] = { percentages: [], grades: 0, avg: 0 };
    }
    subjectStats[subject].percentages.push(Number(r.percentage || 0));
    if (r.grade) subjectStats[subject].grades += 1;
  }

  for (const subject of Object.keys(subjectStats)) {
    const data = subjectStats[subject];
    data.avg =
      data.percentages.length > 0
        ? Number(
            (
              data.percentages.reduce((a, b) => a + b, 0) / data.percentages.length
            ).toFixed(2)
          )
        : 0;
  }

  const strengths = [];
  const weakAreas = [];

  for (const subject of Object.keys(subjectStats)) {
    const avg = subjectStats[subject].avg;
    if (avg >= 80) strengths.push({ subject, avg });
    if (avg < 70) weakAreas.push({ subject, avg });
  }

  const parentSummary = {
    overall: {
      attendance: attendanceStats.hasData
        ? `${attendanceStats.percentage.toFixed(1)}%`
        : "No records yet",
      academics: performance.hasData
        ? `${performance.avgPercentage.toFixed(1)}%`
        : "No results yet",
      assignments: assignmentStats.hasData
        ? `${assignmentStats.completionRate.toFixed(1)}%`
        : "No assignments yet",
    },
    strengths:
      strengths.length > 0
        ? `Strong performance in: ${strengths.map((s) => s.subject).join(", ")}`
        : performance.hasData
          ? "Consistent effort across evaluated subjects"
          : "No graded assessments available yet",
    areasForImprovement:
      weakAreas.length > 0
        ? `Focus on: ${weakAreas.map((w) => w.subject).join(", ")}`
        : performance.hasData
          ? "Maintain current progress"
          : "Monitor upcoming assessments as results are published",
    riskLevel: riskData?.insufficientData
      ? "insufficient_data"
      : riskData?.riskLevel || "unknown",
    analysisType: "rule-based",
    recommendations: riskData?.recommendations || [],
  };

  const attendanceTrend = !attendanceStats.hasData
    ? "insufficient_data"
    : attendanceStats.percentage >= 90
      ? "excellent"
      : attendanceStats.percentage >= 75
        ? "good"
        : "needs_attention";

  const performanceTrend = !performance.hasData
    ? "insufficient_data"
    : performance.avgPercentage >= 85
      ? "strong"
      : performance.avgPercentage >= 70
        ? "stable"
        : "needs_attention";

  const teacherSummary = {
    student: {
      id: student.studentId,
      name: `${student.firstName} ${student.lastName}`,
      course: student.course,
      department: student.department,
      year: student.academicYear,
      semester: student.semester,
      section: student.section,
    },
    attendanceTrend,
    performanceTrend,
    subjectAnalysis: subjectStats,
    riskFactors: riskData?.reasons || [],
    interventionNeeded:
      !riskData?.insufficientData &&
      (riskData?.riskLevel === "high" || riskData?.riskLevel === "medium"),
    analysisType: "rule-based",
  };

  return {
    studentId,
    studentName: `${student.firstName} ${student.lastName}`,
    generatedAt: new Date().toISOString(),
    analysisType: "rule-based",
    parentSummary,
    teacherSummary,
    rawData: {
      attendancePercentage: attendanceStats.percentage,
      attendanceStats,
      performance,
      assignmentStats,
      subjectStats,
    },
  };
};

module.exports = {
  getAttendanceStats,
  calculateAttendancePercentage,
  getStudentPerformance,
  getAssignmentStats,
  assessStudentRisk,
  generateProgressSummary,
  generateRiskExplanation,
  generateRecommendations,
  AI_CONFIG,
};