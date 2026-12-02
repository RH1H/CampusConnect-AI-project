/**
 * AI Service - Frontend wrapper for AI analytics API
 */

import API from "../config/api";
import axios from "axios";

const getAuthConfig = (token) => ({
  headers: { Authorization: `Bearer ${token}` },
});

// Get student token
const getStudentToken = () =>
  localStorage.getItem("studentToken") || sessionStorage.getItem("studentToken");

const getTeacherToken = () =>
  localStorage.getItem("teacherToken") || sessionStorage.getItem("teacherToken");

const getParentToken = () =>
  localStorage.getItem("parentToken") || sessionStorage.getItem("parentToken");

/**
 * Get AI progress summary for a student
 */
export const getStudentProgressSummary = async (studentId, role = "parent") => {
  try {
    let token, baseUrl;

    if (role === "student") {
      token = getStudentToken();
      baseUrl = API.ai;
    } else if (role === "teacher") {
      token = getTeacherToken();
      baseUrl = API.ai;
    } else {
      token = getParentToken();
      baseUrl = API.ai;
    }

    if (!token) throw new Error("Authentication required");

    const response = await axios.get(
      `${baseUrl}/student/${studentId}`,
      getAuthConfig(token)
    );

    return response.data;
  } catch (error) {
    console.error("Error fetching progress summary:", error);
    throw error;
  }
};

/**
 * Get risk assessment for student(s)
 */
export const getRiskAssessment = async (studentId = null) => {
  try {
    const token = getTeacherToken();
    if (!token) throw new Error("Teacher authentication required");

    const url = studentId
      ? `${API.ai}/risk-assessment/${studentId}`
      : `${API.ai}/risk-assessment`;

    const response = await axios.get(url, getAuthConfig(token));
    return response.data;
  } catch (error) {
    console.error("Error fetching risk assessment:", error);
    throw error;
  }
};

/**
 * Generate AI recommendations for a student
 */
export const getAIRecommendations = async (studentId) => {
  try {
    const token = getTeacherToken();
    if (!token) throw new Error("Teacher authentication required");

    const response = await axios.get(
      `${API.improvementPlan}/${studentId}/recommendations`,
      getAuthConfig(token)
    );

    return response.data;
  } catch (error) {
    console.error("Error fetching AI recommendations:", error);
    throw error;
  }
};

/**
 * Get improvement plan for a student
 */
export const getImprovementPlan = async (studentId) => {
  try {
    const token = getTeacherToken() || getParentToken();
    if (!token) throw new Error("Authentication required");

    const response = await axios.get(
      `${API.improvementPlan}/student/${studentId}`,
      getAuthConfig(token)
    );

    return response.data;
  } catch (error) {
    console.error("Error fetching improvement plan:", error);
    throw error;
  }
};

/**
 * Update improvement plan
 */
export const updateImprovementPlan = async (planId, updates) => {
  try {
    const token = getTeacherToken() || getParentToken();
    if (!token) throw new Error("Authentication required");

    const response = await axios.put(
      `${API.improvementPlan}/${planId}`,
      updates,
      getAuthConfig(token)
    );

    return response.data;
  } catch (error) {
    console.error("Error updating improvement plan:", error);
    throw error;
  }
};

/**
 * Add comment to improvement plan
 */
export const addImprovementPlanComment = async (planId, content) => {
  try {
    const token = getTeacherToken() || getParentToken();
    if (!token) throw new Error("Authentication required");

    const response = await axios.post(
      `${API.improvementPlan}/${planId}/comments`,
      { content },
      getAuthConfig(token)
    );

    return response.data;
  } catch (error) {
    console.error("Error adding comment:", error);
    throw error;
  }
};

/**
 * Translate message content
 */
export const translateMessage = async (messageId, targetLanguage) => {
  try {
    const token = getTeacherToken() || getParentToken();
    if (!token) throw new Error("Authentication required");

    const response = await axios.post(
      `${API.messages}/${messageId}/translate`,
      { targetLanguage },
      getAuthConfig(token)
    );

    return response.data;
  } catch (error) {
    console.error("Error translating message:", error);
    throw error;
  }
};

/**
 * Get students with risk assessment (for teacher dashboard)
 */
export const getStudentsWithRisk = async () => {
  try {
    const token = getTeacherToken();
    if (!token) throw new Error("Teacher authentication required");

    const response = await axios.get(
      `${API.ai}/risk-assessment`,
      getAuthConfig(token)
    );

    return response.data;
  } catch (error) {
    console.error("Error fetching students with risk:", error);
    throw error;
  }
};

/**
 * Run risk assessment update for all students (admin)
 */
export const updateRiskAssessments = async () => {
  try {
    const token = localStorage.getItem("adminToken") || sessionStorage.getItem("adminToken");
    if (!token) throw new Error("Admin authentication required");

    const response = await axios.post(
      `${API.ai}/update-risk-assessments`,
      {},
      getAuthConfig(token)
    );

    return response.data;
  } catch (error) {
    console.error("Error updating risk assessments:", error);
    throw error;
  }
};

/**
 * Get platform-wide analytics (super admin)
 */
export const getPlatformAnalytics = async () => {
  try {
    const token = localStorage.getItem("superAdminToken") || sessionStorage.getItem("superAdminToken");
    if (!token) throw new Error("Super admin authentication required");

    const response = await axios.get(
      `${API.ai}/platform`,
      getAuthConfig(token)
    );

    return response.data;
  } catch (error) {
    console.error("Error fetching platform analytics:", error);
    throw error;
  }
};

// Demo mode helpers
export const getDemoProgressSummary = (studentName = "Rahul") => ({
  studentId: "demo-1",
  studentName,
  generatedAt: new Date().toISOString(),
  parentSummary: {
    overall: {
      attendance: "87%",
      academics: "78%",
      assignments: "92%",
    },
    strengths: "Strong performance in: Mathematics, Physics",
    areasForImprovement: "Focus on: Chemistry, English Literature",
    riskLevel: "low",
    recommendations: [
      { priority: "high", action: "Practice Chemistry equations daily", responsible: "student" },
      { priority: "medium", action: "Review English literature notes weekly", responsible: "parent" },
    ],
  },
  teacherSummary: {
    student: {
      id: "STU001",
      name: studentName,
      course: "B.Tech CSE",
      department: "Computer Science",
      year: "2026-2027",
      semester: "3",
      section: "A",
    },
    attendanceTrend: "good",
    performanceTrend: "stable",
    subjectAnalysis: {
      Mathematics: { avg: 85, percentages: [82, 85, 88, 84] },
      Physics: { avg: 80, percentages: [78, 82, 79, 81] },
      Chemistry: { avg: 65, percentages: [62, 67, 64, 68] },
      English: { avg: 72, percentages: [70, 74, 71, 73] },
    },
    riskFactors: [],
    interventionNeeded: false,
  },
  rawData: {
    attendancePercentage: 87,
    performance: { avgPercentage: 75.5, totalAssessments: 8, grades: { A: 3, B: 4, C: 1 } },
    assignmentStats: { total: 12, submitted: 11, pending: 1, completionRate: 91.67 },
    subjectStats: {
      Mathematics: { avg: 85, percentages: [82, 85, 88, 84] },
      Physics: { avg: 80, percentages: [78, 82, 79, 81] },
      Chemistry: { avg: 65, percentages: [62, 67, 64, 68] },
      English: { avg: 72, percentages: [70, 74, 71, 73] },
    },
  },
});

export const getDemoRiskAssessment = () => ({
  students: [
    { _id: "1", student: { studentId: "STU001", firstName: "Rahul", lastName: "Sharma", course: "B.Tech", department: "CSE", academicYear: "2026-2027", semester: "3", section: "A" }, riskLevel: "high", riskScore: 0.85, reasons: [{ category: "grades", description: "Low average grade: 52%", weight: 0.35 }, { category: "assignments", description: "Low assignment completion: 40%", weight: 0.25 }], latestAttendancePercentage: 65, avgGrade: 52, pendingAssignments: 6 },
    { _id: "2", student: { studentId: "STU002", firstName: "Priya", lastName: "Patel", course: "B.Tech", department: "ECE", academicYear: "2026-2027", semester: "3", section: "B" }, riskLevel: "medium", riskScore: 0.55, reasons: [{ category: "attendance", description: "Moderate attendance at 72%", weight: 0.25 }], latestAttendancePercentage: 72, avgGrade: 70, pendingAssignments: 2 },
    { _id: "3", student: { studentId: "STU003", firstName: "Arjun", lastName: "Kumar", course: "B.Tech", department: "ME", academicYear: "2026-2027", semester: "3", section: "A" }, riskLevel: "low", riskScore: 0.15, reasons: [], latestAttendancePercentage: 92, avgGrade: 88, pendingAssignments: 0 },
  ],
});