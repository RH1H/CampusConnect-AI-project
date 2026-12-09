
const { GoogleGenAI } = require("@google/genai");
const StudentPerformance = require("../models/StudentPerformance");

let genAIClient = null;

const getClient = () => {
  const apiKey = String(process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) return null;
  if (!genAIClient) {
    genAIClient = new GoogleGenAI({ apiKey });
  }
  return genAIClient;
};

const withTimeout = (promise, ms = 12000) =>
  Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error("Gemini AI request timed out")), ms)
    ),
  ]);

/**
 * Strip all personal identifiers before constructing AI payload.
 */
const buildAnonymizedAnalyticsPayload = (analytics, riskAssessment) => ({
  academicContext: {
    course: analytics.studentInfo.course,
    semester: analytics.studentInfo.semester,
  },
  attendance: {
    hasData: analytics.attendance.hasData,
    effectivePercentage: analytics.attendance.effectivePercentage,
    rawPercentage: analytics.attendance.rawPercentage,
    totalSessions: analytics.attendance.totalSessions,
    excusedLeaveDays: analytics.leaves.approvedDays,
  },
  academics: {
    hasData: analytics.academics.hasData,
    hasStandaloneExamResults: analytics.academics.hasStandaloneExamResults,
    averagePercentage: analytics.academics.averagePercentage,
    improvementTrend: analytics.academics.improvementTrend,
    improvementDelta: analytics.academics.improvementDelta,
  },
  assignments: {
    hasData: analytics.assignments.hasData,
    total: analytics.assignments.total,
    submitted: analytics.assignments.submitted,
    pending: analytics.assignments.pending,
    overduePending: analytics.assignments.overduePending,
    lateSubmissions: analytics.assignments.lateSubmissions,
    completionRate: analytics.assignments.completionRate,
  },
  subjectBreakdown: analytics.subjectWisePerformance.map((s) => ({
    subject: s.subject,
    attendancePercentage: s.attendancePercentage,
    averageMarksPercentage: s.averageMarksPercentage,
    assignmentsPending: s.assignmentsPending,
    trend: s.trend,
  })),
  riskClassification: {
    riskLevel: riskAssessment?.riskLevel || "insufficient_data",
    reasons: (riskAssessment?.reasons || []).map((r) => r.description),
  },
});

/**
 * Deterministic fallback recommendations derived strictly from calculated analytics.
 */
const buildDeterministicRecommendations = (analytics, riskAssessment) => {
  const riskLevel = riskAssessment?.riskLevel || "low";
  const hasAtt = analytics.attendance.hasData;
  const hasAcad = analytics.academics.hasData;
  const hasAsg = analytics.assignments.hasData;

  const weakSubjects = analytics.subjectWisePerformance
    .filter(
      (s) =>
        (s.averageMarksPercentage !== null && s.averageMarksPercentage < 75) ||
        (s.attendancePercentage !== null && s.attendancePercentage < 75) ||
        s.assignmentsPending > 0
    )
    .map((s) => ({
      subject: s.subject,
      focusArea:
        s.averageMarksPercentage !== null && s.averageMarksPercentage < 75
          ? `Score average is ${s.averageMarksPercentage}%`
          : s.attendancePercentage !== null && s.attendancePercentage < 75
            ? `Attendance is ${s.attendancePercentage}%`
            : `${s.assignmentsPending} pending assignment(s)`,
      suggestion: `Dedicate 30-45 minutes on alternating days to review core concepts and practice questions in ${s.subject}.`,
    }));

  const summaryParts = [];
  if (hasAtt) {
    summaryParts.push(
      `Attendance stands at ${analytics.attendance.effectivePercentage}% across ${analytics.attendance.totalSessions} sessions`
    );
  }
  if (hasAcad) {
    summaryParts.push(
      `evaluated academic average is ${analytics.academics.averagePercentage}% (${analytics.academics.improvementTrend} trend)`
    );
  }
  if (hasAsg) {
    summaryParts.push(
      `assignment completion is ${analytics.assignments.completionRate}% (${analytics.assignments.submitted}/${analytics.assignments.total} submitted)`
    );
  }

  const performanceSummary =
    summaryParts.length > 0
      ? `Based on verified records: ${summaryParts.join("; ")}.`
      : "Limited academic records are available right now. Insights will update automatically as attendance, assignments, and evaluations are recorded.";

  const attendanceSuggestions = !hasAtt
    ? ["No attendance sessions are recorded yet. Attend scheduled classes consistently as sessions begin."]
    : analytics.attendance.effectivePercentage < 85
      ? [
          `Aim to attend upcoming sessions consistently to raise attendance above 85% (currently ${analytics.attendance.effectivePercentage}%).`,
          "Submit leave requests in advance through the portal whenever an unavoidable absence occurs.",
        ]
      : [
          `Strong attendance at ${analytics.attendance.effectivePercentage}%. Maintain consistent class participation.`,
        ];

  const assignmentStrategies = !hasAsg
    ? ["No active assignments have been published for your class yet."]
    : analytics.assignments.pending > 0
      ? [
          `Prioritize the ${analytics.assignments.pending} pending assignment(s) starting with the earliest deadline.`,
          analytics.assignments.lateSubmissions > 0
            ? "Start assignments at least 3 days before deadlines to avoid late submissions."
            : "Break larger assignments into 30-minute daily work blocks.",
        ]
      : ["All active assignments are submitted. Keep reviewing graded feedback to strengthen understanding."];

  const personalizedStudyPlan = [
    {
      dayBlock: "Mon - Tue",
      focus: weakSubjects[0]?.subject || "Core Coursework",
      activity: "Review lecture notes and study materials for 40 minutes, then solve 5 practice questions.",
    },
    {
      dayBlock: "Wed - Thu",
      focus: weakSubjects[1]?.subject || "Assignment Progress",
      activity:
        analytics.assignments.pending > 0
          ? "Complete and review one pending assignment milestone before checking deadlines."
          : "Summarize key formulas/concepts and self-test weak topics.",
    },
    {
      dayBlock: "Fri - Sat",
      focus: "Revision & Doubt Clearing",
      activity: "Prepare 2-3 specific questions for faculty office hours and review weekly goals.",
    },
  ];

  const teacherInterventions =
    riskLevel === "high" || riskLevel === "moderate"
      ? [
          "Schedule a brief supportive 1-on-1 check-in to identify roadblocks.",
          weakSubjects.length > 0
            ? `Share targeted revision worksheets for ${weakSubjects.map((w) => w.subject).join(", ")}.`
            : "Monitor upcoming assignment submission milestones closely.",
          "Coordinate with parents if attendance or missed-task patterns continue.",
        ]
      : [
          "Acknowledge consistent progress and share enrichment resources for continued growth.",
        ];

  const parentSummary =
    summaryParts.length > 0
      ? `Your child's current progress summary: ${summaryParts.join(", ")}. ${
          weakSubjects.length > 0
            ? `Encouraging focused revision in ${weakSubjects.map((w) => w.subject).join(", ")} will be helpful.`
            : "Encouraging regular study routines and on-time submissions will help maintain momentum."
        }`
      : "Academic records are still being collected. Please check back after upcoming classes and assignments.";

  const weeklyGoals = [
    hasAtt
      ? "Attend 100% of scheduled classes this week."
      : "Maintain regular attendance as sessions are logged.",
    analytics.assignments.pending > 0
      ? `Complete at least ${Math.min(2, analytics.assignments.pending)} pending assignment(s) before deadline.`
      : "Stay ahead of upcoming assignment deadlines.",
    weakSubjects.length > 0
      ? `Complete 3 focused 30-minute study sessions in ${weakSubjects[0].subject}.`
      : "Review weekly class notes and study materials for every enrolled subject.",
  ];

  return {
    source: "deterministic-rule-based",
    aiGenerated: false,
    generatedAt: new Date().toISOString(),
    performanceSummary,
    weakSubjects,
    attendanceSuggestions,
    assignmentStrategies,
    personalizedStudyPlan,
    teacherInterventions,
    parentSummary,
    weeklyGoals,
    dataDisclaimer: analytics.academics.examModuleNotice || "",
  };
};

const parseGeminiJson = (rawText) => {
  const cleaned = String(rawText || "")
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  return JSON.parse(cleaned);
};

/**
 * Generate personalized academic recommendations via Gemini API with deterministic fallback.
 * Never sends PII and never invents marks or attendance records.
 */
const generatePersonalizedRecommendations = async (
  analytics,
  riskAssessment,
  { persist = true } = {}
) => {
  const fallback = buildDeterministicRecommendations(analytics, riskAssessment);
  const client = getClient();

  if (!client) {
    if (persist && analytics?.studentInfo?._id) {
      await StudentPerformance.updateOne(
        { student: analytics.studentInfo._id },
        {
          $set: {
            latestAiRecommendations: {
              source: fallback.source,
              generatedAt: new Date(),
              payload: fallback,
            },
          },
        }
      ).catch(() => {});
    }
    return fallback;
  }

  const anonymizedInput = buildAnonymizedAnalyticsPayload(analytics, riskAssessment);
  const model = String(process.env.GEMINI_MODEL || "gemini-2.5-flash").trim();

  const systemInstruction = [
    "You are an educational academic support advisor for CampusConnect AI.",
    "Use ONLY the provided anonymized analytics JSON. NEVER invent marks, attendance numbers, exam scores, or personal details.",
    "Use supportive, encouraging, constructive language—avoid punitive or discouraging labels.",
    "If any metric has hasData=false, acknowledge that data is not yet available rather than assuming failure.",
    "Return ONLY valid JSON with exact keys:",
    "{",
    '  "performanceSummary": "string",',
    '  "weakSubjects": [{"subject": "string", "focusArea": "string", "suggestion": "string"}],',
    '  "attendanceSuggestions": ["string"],',
    '  "assignmentStrategies": ["string"],',
    '  "personalizedStudyPlan": [{"dayBlock": "string", "focus": "string", "activity": "string"}],',
    '  "teacherInterventions": ["string"],',
    '  "parentSummary": "string",',
    '  "weeklyGoals": ["string"]',
    "}",
  ].join("\n");

  try {
    const response = await withTimeout(
      client.models.generateContent({
        model,
        contents: `Generate personalized academic recommendations from this anonymized student analytics data:\n${JSON.stringify(
          anonymizedInput
        )}`,
        config: {
          systemInstruction,
          temperature: 0.35,
          maxOutputTokens: 900,
        },
      }),
      12000
    );

    const parsed = parseGeminiJson(response?.text);
    const structured = {
      source: "gemini",
      aiGenerated: true,
      generatedAt: new Date().toISOString(),
      performanceSummary:
        typeof parsed.performanceSummary === "string" && parsed.performanceSummary.trim()
          ? parsed.performanceSummary.trim()
          : fallback.performanceSummary,
      weakSubjects: Array.isArray(parsed.weakSubjects)
        ? parsed.weakSubjects
        : fallback.weakSubjects,
      attendanceSuggestions: Array.isArray(parsed.attendanceSuggestions)
        ? parsed.attendanceSuggestions
        : fallback.attendanceSuggestions,
      assignmentStrategies: Array.isArray(parsed.assignmentStrategies)
        ? parsed.assignmentStrategies
        : fallback.assignmentStrategies,
      personalizedStudyPlan: Array.isArray(parsed.personalizedStudyPlan)
        ? parsed.personalizedStudyPlan
        : fallback.personalizedStudyPlan,
      teacherInterventions: Array.isArray(parsed.teacherInterventions)
        ? parsed.teacherInterventions
        : fallback.teacherInterventions,
      parentSummary:
        typeof parsed.parentSummary === "string" && parsed.parentSummary.trim()
          ? parsed.parentSummary.trim()
          : fallback.parentSummary,
      weeklyGoals: Array.isArray(parsed.weeklyGoals)
        ? parsed.weeklyGoals
        : fallback.weeklyGoals,
      dataDisclaimer: analytics.academics.examModuleNotice || "",
    };

    if (persist && analytics?.studentInfo?._id) {
      await StudentPerformance.updateOne(
        { student: analytics.studentInfo._id },
        {
          $set: {
            latestAiRecommendations: {
              source: "gemini",
              generatedAt: new Date(),
              payload: structured,
            },
          },
        }
      ).catch(() => {});
    }

    return structured;
  } catch (error) {
    console.error("AI recommendation Gemini fallback:", error?.message || "GEMINI_ERROR");
    if (persist && analytics?.studentInfo?._id) {
      await StudentPerformance.updateOne(
        { student: analytics.studentInfo._id },
        {
          $set: {
            latestAiRecommendations: {
              source: fallback.source,
              generatedAt: new Date(),
              payload: fallback,
            },
          },
        }
      ).catch(() => {});
    }
    return fallback;
  }
};

module.exports = {
  buildDeterministicRecommendations,
  generatePersonalizedRecommendations,
};
