/**
 * AI Analytics Service Abstraction
 *
 * This service provides AI-powered analytics for student performance analysis,
 * risk detection, progress summaries, and recommendations.
 *
 * It can be backed by:
 * - External LLM API (OpenAI, Claude, etc.) for advanced analysis
 * - Rule-based algorithms for basic analytics (fallback)
 * - Machine learning models for pattern detection
 */

const Student = require("../models/Student");
const Attendance = require("../models/Attendance");
const Submission = require("../models/Submission");
const Result = require("../models/Result");
const Assignment = require("../models/Assignment");
const StudentRiskAssessment = require("../models/StudentRiskAssessment");

// Configure AI API
const AI_CONFIG = {
  apiKey: process.env.AI_API_KEY || "",
  endpoint: process.env.AI_API_ENDPOINT || "",
  provider: process.env.AI_PROVIDER || "openai",
  enabled: !!(process.env.AI_API_KEY && process.env.AI_API_ENDPOINT),
  demoMode: !!(process.env.AI_DEMO_MODE === "true" || !process.env.AI_API_KEY),
};

/**
 * Calculate student attendance percentage
 * @param {ObjectId} studentId
 * @returns {Promise<number>}
 */
const calculateAttendancePercentage = async (studentId, institutionCode) => {
  const attendanceRecords = await Attendance.find({
    "records.student": studentId,
    institutionCode,
  }).select("records.date");

  if (!attendanceRecords || attendanceRecords.length === 0) {
    return 0;
  }

  const totalSessions = attendanceRecords.reduce((total, record) => {
    return total + (record.records?.length || 0);
  }, 0);

  const presentCount = attendanceRecords.reduce((total, record) => {
    const studentRecord = record.records?.find(
      (r) => r.student.toString() === studentId.toString()
    );
    return studentRecord?.status === "Present" ? total + 1 : total;
  }, 0);

  return totalSessions > 0 ? (presentCount / totalSessions) * 100 : 0;
};

/**
 * Get student academic performance
 * @param {ObjectId} studentId
 * @returns {Promise<Object>}
 */
const getStudentPerformance = async (studentId, institutionCode) => {
  const results = await Result.find({
    student: studentId,
    institutionCode,
  }).select("marksObtained maxMarks percentage grade examDate assessment");

  if (!results || results.length === 0) {
    return {
      avgPercentage: 0,
      totalAssessments: 0,
      grades: {},
    };
  }

  const avgPercentage = results.reduce((sum, r) => sum + (r.percentage || 0), 0) / results.length;

  const grades = {};
  results.forEach((r) => {
    const grade = r.grade || "Unknown";
    grades[grade] = (grades[grade] || 0) + 1;
  });

  return {
    avgPercentage: Number(avgPercentage.toFixed(2)),
    totalAssessments: results.length,
    grades,
    latestResult: results[0],
  };
};

/**
 * Get student assignment completion stats
 * @param {ObjectId} studentId
 * @returns {Promise<Object>}
 */
const getAssignmentStats = async (studentId) => {
  const assignments = await Assignment.find().select("_id submissionDeadline");
  const submissions = await Submission.find({ student: studentId }).select("submittedAt submittedFile status");

  const totalAssignments = assignments.length;
  const submittedCount = submissions.filter((s) => s.submittedAt).length;
  const pendingCount = totalAssignments - submittedCount;

  return {
    total: totalAssignments,
    submitted: submittedCount,
    pending: pendingCount,
    completionRate: totalAssignments > 0 ? (submittedCount / totalAssignments) * 100 : 0,
  };
};

/**
 * Assess student risk level based on multiple factors
 * @param {ObjectId} studentId
 * @param {string} institutionCode
 * @returns {Promise<Object>}
 */
const assessStudentRisk = async (studentId, institutionCode) => {
  const student = await Student.findById(studentId);
  if (!student) return null;

  const [attendancePercentage, performance, assignmentStats] = await Promise.all([
    calculateAttendancePercentage(studentId, institutionCode),
    getStudentPerformance(studentId, institutionCode),
    getAssignmentStats(studentId),
  ]);

  let riskScore = 0;
  const reasons = [];

  // Attendance risk factor (weight: 0.4)
  if (attendancePercentage < 50) {
    riskScore += 0.4;
    reasons.push({
      category: "attendance",
      description: `Low attendance at ${attendancePercentage.toFixed(1)}%`,
      weight: 0.4,
    });
  } else if (attendancePercentage < 75) {
    riskScore += 0.25;
    reasons.push({
      category: "attendance",
      description: `Moderate attendance at ${attendancePercentage.toFixed(1)}%`,
      weight: 0.25,
    });
  }

  // Academic performance risk factor (weight: 0.35)
  if (performance.avgPercentage < 50) {
    riskScore += 0.35;
    reasons.push({
      category: "grades",
      description: `Low average grade: ${performance.avgPercentage.toFixed(1)}%`,
      weight: 0.35,
    });
  } else if (performance.avgPercentage < 75) {
    riskScore += 0.15;
    reasons.push({
      category: "grades",
      description: `Moderate average grade: ${performance.avgPercentage.toFixed(1)}%`,
      weight: 0.15,
    });
  }

  // Assignment completion risk factor (weight: 0.25)
  if (assignmentStats.completionRate < 50) {
    riskScore += 0.25;
    reasons.push({
      category: "assignments",
      description: `Low assignment completion: ${(assignmentStats.completionRate || 0).toFixed(1)}%`,
      weight: 0.25,
    });
  } else if (assignmentStats.pending > 3) {
    riskScore += 0.1;
    reasons.push({
      category: "assignments",
      description: `${assignmentStats.pending} pending assignments`,
      weight: 0.1,
    });
  }

  let riskLevel = "low";
  if (riskScore >= 0.7) riskLevel = "high";
  else if (riskScore >= 0.4) riskLevel = "medium";

  // Generate explanation
  const explanation = generateRiskExplanation(riskLevel, attendancePercentage, performance.avgPercentage, assignmentStats.completionRate);

  // Generate recommendations
  const recommendations = generateRecommendations(riskLevel, reasons);

  return {
    student: studentId,
    studentId: student.studentId,
    institutionCode,
    riskLevel,
    riskScore: Number(riskScore.toFixed(2)),
    reasons,
    latestAttendancePercentage: Number(attendancePercentage.toFixed(1)),
    avgGrade: Number(performance.avgPercentage.toFixed(1)),
    pendingAssignments: assignmentStats.pending,
    completedAssignments: assignmentStats.submitted,
    totalAssignments: assignmentStats.total,
    aiGenerated: true,
    aiExplanation: explanation,
    recommendations,
  };
};

/**
 * Generate human-readable risk explanation
 */
const generateRiskExplanation = (riskLevel, attendance, avgGrade, assignmentCompletion) => {
  if (riskLevel === "high") {
    return `This student shows significant risk indicators with ${attendance.toFixed(1)}% attendance, an average grade of ${avgGrade.toFixed(1)}%, and only ${(assignmentCompletion || 0).toFixed(1)}% assignment completion. Immediate intervention is recommended.`;
  } else if (riskLevel === "medium") {
    return `This student shows moderate risk with ${attendance.toFixed(1)}% attendance, an average grade of ${avgGrade.toFixed(1)}%, and ${(assignmentCompletion || 0).toFixed(1)}% assignment completion. Monitoring is recommended.`;
  } else {
    return `This student shows healthy academic performance with ${attendance.toFixed(1)}% attendance, an average grade of ${avgGrade.toFixed(1)}%, and ${(assignmentCompletion || 0).toFixed(1)}% assignment completion.`;
  }
};

/**
 * Generate actionable recommendations based on risk analysis
 */
const generateRecommendations = (riskLevel, reasons) => {
  const recommendations = [];

  if (riskLevel === "high") {
    recommendations.push(
      { priority: "high", action: "Schedule an immediate parent-teacher meeting to discuss academic concerns", responsible: "teacher" },
      { priority: "high", action: "Implement daily homework supervision by parent", responsible: "parent" },
      { priority: "medium", action: "Provide additional practice materials for weak subjects", responsible: "teacher" },
    );
  } else if (riskLevel === "medium") {
    recommendations.push(
      { priority: "medium", action: "Send progress summary to parent via secure message", responsible: "teacher" },
      { priority: "medium", action: "Complete pending assignments within 3 days", responsible: "student" },
      { priority: "low", action: "Review class participation and provide encouragement", responsible: "teacher" },
    );
  } else {
    recommendations.push(
      { priority: "low", action: "Continue current study habits", responsible: "student" },
      { priority: "low", action: "Maintain attendance and assignment completion", responsible: "parent" },
    );
  }

  return recommendations;
};

/**
 * Generate AI-powered progress summary
 * @param {ObjectId} studentId
 * @returns {Promise<Object>}
 */
const generateProgressSummary = async (studentId, institutionCode) => {
  const student = await Student.findById(studentId);
  if (!student) return null;

  const [attendancePercentage, performance, assignmentStats] = await Promise.all([
    calculateAttendancePercentage(studentId, institutionCode),
    getStudentPerformance(studentId, institutionCode),
    getAssignmentStats(studentId),
  ]);

  const riskAssessment = await StudentRiskAssessment.findOne({ student: studentId });
  const riskData = riskAssessment || await assessStudentRisk(studentId, institutionCode);

  // Subject-wise analysis
  const subjectPerformance = await Result.find({
    student: studentId,
    institutionCode,
  }).select("percentage subject grade");

  const subjectStats = {};
  subjectPerformance.forEach((r) => {
    const subject = r.subject;
    if (!subjectStats[subject]) {
      subjectStats[subject] = { percentages: [], grades: 0, avg: 0 };
    }
    subjectStats[subject].percentages.push(r.percentage || 0);
    subjectStats[subject].grades += r.grade ? 1 : 0;
  });

  Object.keys(subjectStats).forEach((subject) => {
    const data = subjectStats[subject];
    data.avg = data.percentages.length > 0
      ? data.percentages.reduce((a, b) => a + b, 0) / data.percentages.length
      : 0;
  });

  // Identify strengths and areas for improvement
  const subjects = Object.keys(subjectStats);
  const strengths = [];
  const weakAreas = [];

  subjects.forEach((subject) => {
    const avg = subjectStats[subject].avg;
    if (avg >= 80) strengths.push({ subject, avg });
    if (avg < 70) weakAreas.push({ subject, avg });
  });

  // Generate parent-friendly summary
  const parentSummary = {
    overall: {
      attendance: attendancePercentage.toFixed(1) + "%",
      academics: performance.avgPercentage.toFixed(1) + "%",
      assignments: assignmentStats.completionRate.toFixed(1) + "%",
    },
    strengths: strengths.length > 0
      ? `Strong performance in: ${strengths.map((s) => s.subject).join(", ")}`
      : "Consistent effort across all subjects",
    areasForImprovement: weakAreas.length > 0
      ? `Focus on: ${weakAreas.map((w) => w.subject).join(", ")}`
      : "Maintain current progress",
    riskLevel: riskData?.riskLevel || "unknown",
    recommendations: riskData?.recommendations || [],
  };

  // Generate teacher-focused summary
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
    attendanceTrend: attendancePercentage > 90 ? "good" : attendancePercentage > 75 ? "good" : "needs_attention",
    performanceTrend: performance.avgPercentage > 85 ? "improving" : performance.avgPercentage > 70 ? "stable" : "declining",
    subjectAnalysis: subjectStats,
    riskFactors: riskData?.reasons || [],
    interventionNeeded: riskData?.riskLevel === "high" || riskData?.riskLevel === "medium",
  };

  return {
    studentId,
    studentName: `${student.firstName} ${student.lastName}`,
    generatedAt: new Date().toISOString(),
    parentSummary,
    teacherSummary,
    rawData: {
      attendancePercentage,
      performance,
      assignmentStats,
      subjectStats,
    },
  };
};

module.exports = {
  calculateAttendancePercentage,
  getStudentPerformance,
  getAssignmentStats,
  assessStudentRisk,
  generateProgressSummary,
  generateRiskExplanation: generateRiskExplanation,
  generateRecommendations,
  AI_CONFIG,
};