
const mongoose = require("mongoose");
const Student = require("../models/Student");
const Parent = require("../models/Parent");
const Admin = require("../models/Admin");
const Attendance = require("../models/Attendance");
const AnalyticsSettings = require("../models/AnalyticsSettings");
const StudentRiskAssessment = require("../models/StudentRiskAssessment");
const {
  getAssignedStudentScopeForTeacher,
  getStudentFullAnalytics,
} = require("../services/performanceAnalyticsService");
const {
  getAnalyticsSettings,
  assessAndPersistStudentRisk,
} = require("../services/riskAssessmentService");
const {
  generatePersonalizedRecommendations,
} = require("../services/aiRecommendationService");
const {
  dispatchEarlyWarningNotifications,
} = require("../services/earlyWarningNotificationService");

const escapeRegex = (value) =>
  String(value ?? "").trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const exactRegex = (value) => new RegExp(`^${escapeRegex(value)}$`, "i");

const normalizeLower = (value) => String(value ?? "").trim().toLowerCase();

const csvEscape = (value) => {
  const str = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
};

const resolveAdminInstitutionScope = async (req) => {
  const adminId = req.admin?.id || req.user?.id;
  if (!adminId || !mongoose.Types.ObjectId.isValid(adminId)) return null;
  const admin = await Admin.findById(adminId)
    .select("institutionCode role status")
    .lean();
  if (!admin || admin.status !== "Active") return null;
  return String(admin.institutionCode || "").trim().toUpperCase();
};

/**
 * Authorize access to a specific student's analytics across all 4 portals.
 */
const authorizeStudentAccess = async (req, targetStudentId) => {
  if (!mongoose.Types.ObjectId.isValid(targetStudentId)) {
    return { ok: false, status: 400, message: "Invalid student ID." };
  }

  const user = req.analyticsUser;
  if (!user) {
    return { ok: false, status: 401, message: "Authentication required." };
  }

  const student = await Student.findById(targetStudentId).lean();
  if (!student) {
    return { ok: false, status: 404, message: "Student not found." };
  }

  if (user.role === "student") {
    if (String(student._id) !== String(user.objectId)) {
      return {
        ok: false,
        status: 403,
        message: "Students can only access their own analytics.",
      };
    }
    return { ok: true, student };
  }

  if (user.role === "parent") {
    if (
      !user.studentObjectId ||
      String(user.studentObjectId) !== String(student._id) ||
      normalizeLower(user.institutionCode) !== normalizeLower(student.institutionCode)
    ) {
      return {
        ok: false,
        status: 403,
        message: "Parents can only access their verified linked child's analytics.",
      };
    }
    return { ok: true, student };
  }

  if (user.role === "teacher") {
    if (
      normalizeLower(user.institutionCode) !== normalizeLower(student.institutionCode)
    ) {
      return {
        ok: false,
        status: 403,
        message: "Access denied outside your institution.",
      };
    }
    const scope = await getAssignedStudentScopeForTeacher(user.profile);
    const allowed = scope.studentIds.some(
      (id) => String(id) === String(student._id)
    );
    if (!allowed) {
      return {
        ok: false,
        status: 403,
        message: "You can only access students assigned to your classes/subjects.",
      };
    }
    return { ok: true, student };
  }

  if (user.role === "admin") {
    if (
      user.institutionCode &&
      normalizeLower(user.institutionCode) !== normalizeLower(student.institutionCode)
    ) {
      return {
        ok: false,
        status: 403,
        message: "Access denied outside your assigned institution.",
      };
    }
    return { ok: true, student };
  }

  return { ok: false, status: 403, message: "Access denied." };
};

// ==========================================
// STUDENT: GET MY ANALYTICS
// GET /api/analytics/student/me
// ==========================================
const getMyStudentAnalytics = async (req, res) => {
  try {
    const studentId = req.user?.id || req.user?._id;
    const { startDate = "", endDate = "", subject = "" } = req.query;

    if (!studentId || !mongoose.Types.ObjectId.isValid(studentId)) {
      return res.status(401).json({
        success: false,
        message: "Valid student authentication required.",
      });
    }

    const result = await assessAndPersistStudentRisk(studentId);
    if (!result) {
      return res.status(404).json({
        success: false,
        message: "Student account not found.",
      });
    }

    const analytics =
      startDate || endDate || subject
        ? await getStudentFullAnalytics(studentId, {
            startDate,
            endDate,
            subjectFilter: subject,
            considerApprovedLeave:
              result.settings?.earlyWarningRules?.considerApprovedLeaveInAttendance !==
              false,
          })
        : result.analytics;

    return res.status(200).json({
      success: true,
      analytics,
      riskAssessment: result.riskAssessment,
    });
  } catch (error) {
    console.error("Get my student analytics error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load student analytics.",
    });
  }
};

// ==========================================
// PARENT: GET LINKED CHILD ANALYTICS
// GET /api/analytics/parent/child
// ==========================================
const getParentChildAnalytics = async (req, res) => {
  try {
    const parent = await Parent.findById(req.parentId).lean();
    if (!parent || parent.status !== "Active" || !parent.student) {
      return res.status(403).json({
        success: false,
        message: "Active linked parent account required.",
      });
    }

    const student = await Student.findOne({
      _id: parent.student,
      institutionCode: exactRegex(parent.institutionCode),
      status: "Active",
    })
      .select("_id")
      .lean();

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Verified linked student record not found.",
      });
    }

    const result = await assessAndPersistStudentRisk(
      student._id,
      parent.institutionCode
    );

    if (!result) {
      return res.status(404).json({
        success: false,
        message: "Unable to compute child analytics.",
      });
    }

    return res.status(200).json({
      success: true,
      analytics: result.analytics,
      riskAssessment: result.riskAssessment,
    });
  } catch (error) {
    console.error("Get parent child analytics error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load child performance analytics.",
    });
  }
};

// ==========================================
// MULTI-ROLE: GET STUDENT ANALYTICS BY ID
// GET /api/analytics/student/:studentId
// ==========================================
const getStudentAnalyticsById = async (req, res) => {
  try {
    const { studentId } = req.params;
    const authCheck = await authorizeStudentAccess(req, studentId);
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({
        success: false,
        message: authCheck.message,
      });
    }

    const { startDate = "", endDate = "", subject = "" } = req.query;
    const result = await assessAndPersistStudentRisk(
      authCheck.student._id,
      authCheck.student.institutionCode
    );

    const analytics =
      startDate || endDate || subject
        ? await getStudentFullAnalytics(authCheck.student._id, {
            startDate,
            endDate,
            subjectFilter: subject,
            considerApprovedLeave:
              result.settings?.earlyWarningRules?.considerApprovedLeaveInAttendance !==
              false,
          })
        : result.analytics;

    return res.status(200).json({
      success: true,
      analytics,
      riskAssessment: result.riskAssessment,
    });
  } catch (error) {
    console.error("Get student analytics by ID error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load student analytics.",
    });
  }
};

// ==========================================
// TEACHER: GET ASSIGNED STUDENTS ANALYTICS
// GET /api/analytics/teacher/students
// ==========================================
const getTeacherStudentsAnalytics = async (req, res) => {
  try {
    const teacher = req.teacher;
    const { riskCategory = "all", subject = "all", search = "" } = req.query;

    const scope = await getAssignedStudentScopeForTeacher(teacher);
    if (!scope.studentIds.length) {
      return res.status(200).json({
        success: true,
        count: 0,
        summary: {
          totalStudents: 0,
          highRisk: 0,
          moderateRisk: 0,
          lowRisk: 0,
          insufficientData: 0,
          averageAttendance: 0,
          averageMarks: 0,
          averageAssignmentCompletion: 0,
        },
        assignedSubjects: [],
        students: [],
      });
    }

    const settings = await getAnalyticsSettings(teacher.institutionCode);
    const considerApprovedLeave =
      settings.earlyWarningRules?.considerApprovedLeaveInAttendance !== false;

    const rows = [];
    for (const sid of scope.studentIds) {
      const assignedSubjects = scope.subjectNamesByStudentId.get(String(sid)) || [];
      if (
        subject &&
        subject !== "all" &&
        !assignedSubjects.some((s) => normalizeLower(s) === normalizeLower(subject))
      ) {
        continue;
      }

      const evalOutcome = await assessAndPersistStudentRisk(
        sid,
        teacher.institutionCode
      );
      if (!evalOutcome) continue;

      const { analytics, riskAssessment } = evalOutcome;
      const fullName = analytics.studentInfo.name.toLowerCase();
      const sCode = String(analytics.studentInfo.studentId || "").toLowerCase();
      const q = String(search || "").trim().toLowerCase();

      if (q && !fullName.includes(q) && !sCode.includes(q)) {
        continue;
      }

      const normalizedRisk =
        riskAssessment.riskLevel === "medium" ? "moderate" : riskAssessment.riskLevel;
      if (
        riskCategory &&
        riskCategory !== "all" &&
        normalizedRisk !== riskCategory
      ) {
        continue;
      }

      rows.push({
        student: analytics.studentInfo,
        assignedSubjects,
        attendance: {
          hasData: analytics.attendance.hasData,
          percentage: considerApprovedLeave
            ? analytics.attendance.effectivePercentage
            : analytics.attendance.rawPercentage,
          rawPercentage: analytics.attendance.rawPercentage,
          totalSessions: analytics.attendance.totalSessions,
          subjectWise: analytics.attendance.subjectWise.filter((sw) =>
            assignedSubjects.some((as) => normalizeLower(as) === normalizeLower(sw.subject))
          ),
        },
        academics: {
          hasData: analytics.academics.hasData,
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
        leaves: {
          approvedCount: analytics.leaves.approvedCount,
          pendingCount: analytics.leaves.pendingCount,
          approvedDays: analytics.leaves.approvedDays,
        },
        subjectWisePerformance: analytics.subjectWisePerformance.filter((sp) =>
          assignedSubjects.some((as) => normalizeLower(as) === normalizeLower(sp.subject))
        ),
        riskAssessment,
      });
    }

    const withAtt = rows.filter((r) => r.attendance.hasData);
    const withMarks = rows.filter((r) => r.academics.hasData);
    const withAsg = rows.filter((r) => r.assignments.hasData);

    const avg = (arr, fn) =>
      arr.length > 0
        ? Number((arr.reduce((s, x) => s + fn(x), 0) / arr.length).toFixed(2))
        : 0;

    const assignedSubjects = Array.from(
      new Set(scope.assignments.map((a) => a.subject).filter(Boolean))
    ).sort();

    return res.status(200).json({
      success: true,
      count: rows.length,
      assignedSubjects,
      summary: {
        totalStudents: rows.length,
        highRisk: rows.filter((r) => r.riskAssessment.riskLevel === "high").length,
        moderateRisk: rows.filter((r) =>
          ["moderate", "medium"].includes(r.riskAssessment.riskLevel)
        ).length,
        lowRisk: rows.filter((r) => r.riskAssessment.riskLevel === "low").length,
        insufficientData: rows.filter(
          (r) => r.riskAssessment.riskLevel === "insufficient_data"
        ).length,
        averageAttendance: avg(withAtt, (r) => r.attendance.percentage),
        averageMarks: avg(withMarks, (r) => r.academics.averagePercentage),
        averageAssignmentCompletion: avg(
          withAsg,
          (r) => r.assignments.completionRate
        ),
      },
      students: rows.sort(
        (a, b) =>
          (b.riskAssessment.riskScore || 0) - (a.riskAssessment.riskScore || 0)
      ),
    });
  } catch (error) {
    console.error("Get teacher students analytics error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load assigned student analytics.",
    });
  }
};

// ==========================================
// ADMIN: INSTITUTIONAL ANALYTICS OVERVIEW
// Shared builder for /admin/overview & /export
// ==========================================
const buildAdminInstitutionalAnalytics = async (reqQuery, scopedInst) => {
  const {
    institutionCode,
    course,
    department,
    academicYear,
    semester,
    section,
    subject,
    startDate,
    endDate,
    riskCategory,
  } = reqQuery || {};

  const studentQuery = { status: "Active" };

  if (scopedInst) {
    studentQuery.institutionCode = exactRegex(scopedInst);
  } else if (institutionCode && institutionCode !== "all" && String(institutionCode).trim()) {
    studentQuery.institutionCode = exactRegex(institutionCode);
  }

  if (course && course !== "all" && String(course).trim()) {
    studentQuery.course = exactRegex(course);
  }
  if (department && department !== "all" && String(department).trim()) {
    studentQuery.department = exactRegex(department);
  }
  if (academicYear && academicYear !== "all" && String(academicYear).trim()) {
    studentQuery.academicYear = exactRegex(academicYear);
  }
  if (semester && semester !== "all" && String(semester).trim()) {
    studentQuery.semester = exactRegex(semester);
  }
  if (section && section !== "all" && String(section).trim()) {
    studentQuery.section = exactRegex(section);
  }

  const students = await Student.find(studentQuery)
    .select(
      "_id studentId firstName lastName institutionCode collegeName course department academicYear semester section"
    )
    .lean();

  const targetInstForSettings =
    scopedInst ||
    (institutionCode && institutionCode !== "all" ? institutionCode : "GLOBAL");
  const settings = await getAnalyticsSettings(targetInstForSettings);
  const considerApprovedLeave =
    settings.earlyWarningRules?.considerApprovedLeaveInAttendance !== false;

  const subjectFilter = subject && subject !== "all" ? String(subject).trim() : "";

  const evaluatedRows = [];
  for (const st of students) {
    const analytics = await getStudentFullAnalytics(st._id, {
      startDate: startDate || "",
      endDate: endDate || "",
      subjectFilter,
      considerApprovedLeave,
    });
    if (!analytics) continue;

    // If subject filter was provided, skip students with no activity/enrollment in that subject
    if (
      subjectFilter &&
      analytics.subjectWisePerformance.length === 0
    ) {
      continue;
    }

    const { evaluateStudentRiskFromAnalytics } = require("../services/riskAssessmentService");
    const risk = evaluateStudentRiskFromAnalytics(analytics, settings);

    const normalizedRisk = risk.riskLevel === "medium" ? "moderate" : risk.riskLevel;
    if (
      riskCategory &&
      riskCategory !== "all" &&
      normalizedRisk !== riskCategory
    ) {
      continue;
    }

    evaluatedRows.push({
      student: analytics.studentInfo,
      analytics,
      risk,
    });
  }

  // Groupings
  const groupAggregate = (keyExtractor) => {
    const map = new Map();
    for (const row of evaluatedRows) {
      const key = keyExtractor(row) || "Unspecified";
      const bucket = map.get(key) || {
        name: key,
        studentsCount: 0,
        attSum: 0,
        attCount: 0,
        marksSum: 0,
        marksCount: 0,
        asgSum: 0,
        asgCount: 0,
        supportNeeded: 0,
      };
      bucket.studentsCount += 1;
      if (row.analytics.attendance.hasData) {
        bucket.attSum += row.analytics.attendance.effectivePercentage;
        bucket.attCount += 1;
      }
      if (row.analytics.academics.hasData) {
        bucket.marksSum += row.analytics.academics.averagePercentage;
        bucket.marksCount += 1;
      }
      if (row.analytics.assignments.hasData) {
        bucket.asgSum += row.analytics.assignments.completionRate;
        bucket.asgCount += 1;
      }
      if (["high", "moderate", "medium"].includes(row.risk.riskLevel)) {
        bucket.supportNeeded += 1;
      }
      map.set(key, bucket);
    }

    return Array.from(map.values()).map((b) => ({
      name: b.name,
      studentsCount: b.studentsCount,
      averageAttendance:
        b.attCount > 0 ? Number((b.attSum / b.attCount).toFixed(2)) : 0,
      averagePerformance:
        b.marksCount > 0 ? Number((b.marksSum / b.marksCount).toFixed(2)) : 0,
      assignmentCompletionRate:
        b.asgCount > 0 ? Number((b.asgSum / b.asgCount).toFixed(2)) : 0,
      supportNeeded: b.supportNeeded,
    }));
  };

  // Subject-wise aggregate across filtered students
  const subjectMap = new Map();
  for (const row of evaluatedRows) {
    for (const sp of row.analytics.subjectWisePerformance) {
      const bucket = subjectMap.get(sp.subject) || {
        name: sp.subject,
        studentsCount: 0,
        attSum: 0,
        attCount: 0,
        marksSum: 0,
        marksCount: 0,
        asgSum: 0,
        asgCount: 0,
      };
      bucket.studentsCount += 1;
      if (sp.attendancePercentage !== null) {
        bucket.attSum += sp.attendancePercentage;
        bucket.attCount += 1;
      }
      if (sp.averageMarksPercentage !== null) {
        bucket.marksSum += sp.averageMarksPercentage;
        bucket.marksCount += 1;
      }
      if (sp.assignmentCompletionRate !== null) {
        bucket.asgSum += sp.assignmentCompletionRate;
        bucket.asgCount += 1;
      }
      subjectMap.set(sp.subject, bucket);
    }
  }
  const subjectWisePerformance = Array.from(subjectMap.values()).map((b) => ({
    subject: b.name,
    studentsCount: b.studentsCount,
    averageAttendance:
      b.attCount > 0 ? Number((b.attSum / b.attCount).toFixed(2)) : 0,
    averagePerformance:
      b.marksCount > 0 ? Number((b.marksSum / b.marksCount).toFixed(2)) : 0,
    assignmentCompletionRate:
      b.asgCount > 0 ? Number((b.asgSum / b.asgCount).toFixed(2)) : 0,
  }));

  // Monthly attendance trends via MongoDB aggregation pipeline
  const attMatch = {};
  if (scopedInst) attMatch.institutionCode = exactRegex(scopedInst);
  else if (institutionCode && institutionCode !== "all") {
    attMatch.institutionCode = exactRegex(institutionCode);
  }
  if (course && course !== "all") attMatch.course = exactRegex(course);
  if (section && section !== "all") attMatch.section = exactRegex(section);
  if (startDate || endDate) {
    attMatch.date = {};
    if (startDate) attMatch.date.$gte = String(startDate).slice(0, 10);
    if (endDate) attMatch.date.$lte = String(endDate).slice(0, 10);
  }

  const monthlyAttendanceTrends = await Attendance.aggregate([
    { $match: attMatch },
    { $unwind: "$records" },
    {
      $group: {
        _id: { $substr: ["$date", 0, 7] },
        totalRecords: { $sum: 1 },
        attendedCount: {
          $sum: {
            $cond: [{ $in: ["$records.status", ["Present", "Late"]] }, 1, 0],
          },
        },
      },
    },
    {
      $project: {
        _id: 0,
        month: "$_id",
        totalRecords: 1,
        averageAttendance: {
          $cond: [
            { $gt: ["$totalRecords", 0] },
            {
              $round: [
                {
                  $multiply: [
                    { $divide: ["$attendedCount", "$totalRecords"] },
                    100,
                  ],
                },
                2,
              ],
            },
            0,
          ],
        },
      },
    },
    { $sort: { month: 1 } },
  ]);

  const withAtt = evaluatedRows.filter((r) => r.analytics.attendance.hasData);
  const withMarks = evaluatedRows.filter((r) => r.analytics.academics.hasData);
  const withAsg = evaluatedRows.filter((r) => r.analytics.assignments.hasData);
  const avg = (arr, fn) =>
    arr.length > 0
      ? Number((arr.reduce((s, x) => s + fn(x), 0) / arr.length).toFixed(2))
      : 0;

  const riskDistribution = {
    low: evaluatedRows.filter((r) => r.risk.riskLevel === "low").length,
    moderate: evaluatedRows.filter((r) =>
      ["moderate", "medium"].includes(r.risk.riskLevel)
    ).length,
    high: evaluatedRows.filter((r) => r.risk.riskLevel === "high").length,
    insufficient_data: evaluatedRows.filter(
      (r) => r.risk.riskLevel === "insufficient_data"
    ).length,
  };

  return {
    authorizedInstitution: scopedInst || "ALL",
    settings,
    kpis: {
      totalStudents: evaluatedRows.length,
      averageAttendance: avg(
        withAtt,
        (r) => r.analytics.attendance.effectivePercentage
      ),
      averageAcademicPerformance: avg(
        withMarks,
        (r) => r.analytics.academics.averagePercentage
      ),
      assignmentCompletionRate: avg(
        withAsg,
        (r) => r.analytics.assignments.completionRate
      ),
      studentsRequiringSupport: riskDistribution.high + riskDistribution.moderate,
      hasExamResultsData: evaluatedRows.some(
        (r) => r.analytics.academics.hasStandaloneExamResults
      ),
    },
    riskDistribution,
    departmentWisePerformance: groupAggregate((r) => r.student.department),
    courseWisePerformance: groupAggregate((r) => r.student.course),
    semesterWisePerformance: groupAggregate((r) => r.student.semester),
    subjectWisePerformance,
    monthlyAttendanceTrends,
    students: evaluatedRows.map((r) => ({
      _id: r.student._id,
      studentId: r.student.studentId,
      name: r.student.name,
      institutionCode: r.student.institutionCode,
      course: r.student.course,
      department: r.student.department,
      academicYear: r.student.academicYear,
      semester: r.student.semester,
      section: r.student.section,
      attendancePercentage: r.analytics.attendance.hasData
        ? r.analytics.attendance.effectivePercentage
        : null,
      rawAttendancePercentage: r.analytics.attendance.hasData
        ? r.analytics.attendance.rawPercentage
        : null,
      averageMarksPercentage: r.analytics.academics.hasData
        ? r.analytics.academics.averagePercentage
        : null,
      assignmentCompletionRate: r.analytics.assignments.hasData
        ? r.analytics.assignments.completionRate
        : null,
      pendingAssignments: r.analytics.assignments.pending,
      approvedLeaveDays: r.analytics.leaves.approvedDays,
      riskLevel: r.risk.riskLevel,
      riskScore: r.risk.riskScore,
      reasons: r.risk.reasons,
    })),
  };
};

// GET /api/analytics/admin/overview
const getAdminOverview = async (req, res) => {
  try {
    const scopedInst = await resolveAdminInstitutionScope(req);
    if (scopedInst === null) {
      return res.status(403).json({
        success: false,
        message: "Active admin authorization required.",
      });
    }

    const overview = await buildAdminInstitutionalAnalytics(req.query, scopedInst);
    return res.status(200).json({
      success: true,
      ...overview,
    });
  } catch (error) {
    console.error("Get admin overview error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load institutional analytics.",
    });
  }
};

// GET /api/analytics/export
const exportAdminAnalyticsCsv = async (req, res) => {
  try {
    const scopedInst = await resolveAdminInstitutionScope(req);
    if (scopedInst === null) {
      return res.status(403).json({
        success: false,
        message: "Active admin authorization required.",
      });
    }

    const overview = await buildAdminInstitutionalAnalytics(req.query, scopedInst);
    const headers = [
      "Student ID",
      "Student Name",
      "Institution",
      "Course",
      "Department",
      "Academic Year",
      "Semester",
      "Section",
      "Effective Attendance (%)",
      "Raw Attendance (%)",
      "Academic Average (%)",
      "Assignment Completion (%)",
      "Pending Assignments",
      "Approved Leave Days",
      "Risk Category",
      "Support Reasons",
    ];

    const rows = overview.students.map((s) => [
      s.studentId,
      s.name,
      s.institutionCode,
      s.course,
      s.department,
      s.academicYear,
      s.semester,
      s.section,
      s.attendancePercentage !== null ? s.attendancePercentage : "No Data",
      s.rawAttendancePercentage !== null ? s.rawAttendancePercentage : "No Data",
      s.averageMarksPercentage !== null ? s.averageMarksPercentage : "No Data",
      s.assignmentCompletionRate !== null ? s.assignmentCompletionRate : "No Data",
      s.pendingAssignments,
      s.approvedLeaveDays,
      s.riskLevel,
      (s.reasons || []).map((r) => r.description).join(" | "),
    ]);

    const csvContent = [
      headers.map(csvEscape).join(","),
      ...rows.map((r) => r.map(csvEscape).join(",")),
    ].join("\r\n");

    const fileDate = new Date()
      .toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
      .replace(/-/g, "");

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="campusconnect-analytics-${fileDate}.csv"`
    );
    return res.status(200).send(csvContent);
  } catch (error) {
    console.error("Export analytics CSV error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to export analytics CSV.",
    });
  }
};

// ==========================================
// AI RECOMMENDATIONS (RATE-LIMITED, RBAC)
// POST /api/analytics/recommendations
// ==========================================
const generateRecommendationsEndpoint = async (req, res) => {
  try {
    const user = req.analyticsUser;
    let targetStudentId = req.body?.studentId;

    if (!targetStudentId) {
      if (user.role === "student") targetStudentId = user.id;
      else if (user.role === "parent") targetStudentId = user.studentObjectId;
    }

    if (!targetStudentId) {
      return res.status(400).json({
        success: false,
        message: "studentId is required.",
      });
    }

    const authCheck = await authorizeStudentAccess(req, targetStudentId);
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({
        success: false,
        message: authCheck.message,
      });
    }

    const evalOutcome = await assessAndPersistStudentRisk(
      authCheck.student._id,
      authCheck.student.institutionCode
    );
    const recommendations = await generatePersonalizedRecommendations(
      evalOutcome.analytics,
      evalOutcome.riskAssessment,
      { persist: true }
    );

    return res.status(200).json({
      success: true,
      studentId: authCheck.student._id,
      recommendations,
      riskAssessment: evalOutcome.riskAssessment,
    });
  } catch (error) {
    console.error("Generate recommendations error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to generate academic recommendations.",
    });
  }
};

// ==========================================
// RISK ASSESSMENT READ & RUN (WITH NOTIFICATIONS)
// GET /api/analytics/risk-assessment
// POST /api/analytics/risk-assessment/run
// ==========================================
const getRiskAssessmentsScoped = async (req, res) => {
  try {
    const user = req.analyticsUser;
    const { riskLevel = "all" } = req.query;

    if (user.role === "student") {
      const doc = await StudentRiskAssessment.findOne({ student: user.objectId })
        .populate(
          "student",
          "studentId firstName lastName course department academicYear semester section"
        )
        .lean();
      return res.status(200).json({
        success: true,
        count: doc ? 1 : 0,
        students: doc ? [doc] : [],
      });
    }

    if (user.role === "parent") {
      const doc = user.studentObjectId
        ? await StudentRiskAssessment.findOne({
            student: user.studentObjectId,
            institutionCode: exactRegex(user.institutionCode),
          })
            .populate(
              "student",
              "studentId firstName lastName course department academicYear semester section"
            )
            .lean()
        : null;
      return res.status(200).json({
        success: true,
        count: doc ? 1 : 0,
        students: doc ? [doc] : [],
      });
    }

    const filter = {};
    if (user.role === "teacher") {
      const scope = await getAssignedStudentScopeForTeacher(user.profile);
      filter.student = { $in: scope.studentIds };
      filter.institutionCode = exactRegex(user.institutionCode);
    } else if (user.role === "admin") {
      if (user.institutionCode) {
        filter.institutionCode = exactRegex(user.institutionCode);
      } else if (req.query.institutionCode && req.query.institutionCode !== "all") {
        filter.institutionCode = exactRegex(req.query.institutionCode);
      }
    }

    if (riskLevel && riskLevel !== "all") {
      filter.riskLevel =
        riskLevel === "moderate" ? { $in: ["moderate", "medium"] } : riskLevel;
    }

    const list = await StudentRiskAssessment.find(filter)
      .populate(
        "student",
        "studentId firstName lastName course department academicYear semester section email"
      )
      .sort({ riskScore: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: list.length,
      students: list,
    });
  } catch (error) {
    console.error("Get scoped risk assessments error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load risk assessments.",
    });
  }
};

const runRiskAssessmentEvaluation = async (req, res) => {
  try {
    const user = req.analyticsUser;
    if (!["admin", "teacher"].includes(user.role)) {
      return res.status(403).json({
        success: false,
        message: "Only administrators or teachers can run risk evaluations.",
      });
    }

    let targetStudents = [];
    if (user.role === "teacher") {
      const scope = await getAssignedStudentScopeForTeacher(user.profile);
      targetStudents = await Student.find({
        _id: { $in: scope.studentIds },
        status: "Active",
      })
        .select("_id institutionCode")
        .lean();
    } else {
      const inst = user.institutionCode || req.body?.institutionCode || "";
      const filter = { status: "Active" };
      if (inst && inst !== "ALL") filter.institutionCode = exactRegex(inst);
      targetStudents = await Student.find(filter)
        .select("_id institutionCode")
        .lean();
    }

    let updatedCount = 0;
    let notificationsSent = 0;
    let notificationsSkipped = 0;

    for (const st of targetStudents) {
      const outcome = await assessAndPersistStudentRisk(st._id, st.institutionCode);
      if (!outcome) continue;
      updatedCount += 1;

      const notifSummary = await dispatchEarlyWarningNotifications({
        analytics: outcome.analytics,
        riskAssessment: outcome.riskAssessment,
        previousRiskLevel: outcome.previousRiskLevel,
        settings: outcome.settings,
      });
      notificationsSent += notifSummary.sent;
      notificationsSkipped += notifSummary.skippedDuplicates;
    }

    return res.status(200).json({
      success: true,
      message: `Evaluated ${updatedCount} student(s).`,
      updatedCount,
      notifications: {
        sent: notificationsSent,
        skippedDuplicates: notificationsSkipped,
      },
    });
  } catch (error) {
    console.error("Run risk assessment error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to run risk assessment evaluation.",
    });
  }
};

// ==========================================
// ADMIN: CONFIGURABLE ANALYTICS SETTINGS
// GET /api/analytics/settings
// PUT /api/analytics/settings
// ==========================================
const getAnalyticsSettingsEndpoint = async (req, res) => {
  try {
    const scopedInst = await resolveAdminInstitutionScope(req);
    if (scopedInst === null) {
      return res.status(403).json({
        success: false,
        message: "Active admin authorization required.",
      });
    }

    const requestedInst = String(req.query?.institutionCode || "").trim().toUpperCase();
    const targetInst = scopedInst || requestedInst || "GLOBAL";
    const settings = await getAnalyticsSettings(targetInst);

    return res.status(200).json({
      success: true,
      settings,
    });
  } catch (error) {
    console.error("Get analytics settings error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load analytics threshold settings.",
    });
  }
};

const updateAnalyticsSettingsEndpoint = async (req, res) => {
  try {
    const scopedInst = await resolveAdminInstitutionScope(req);
    if (scopedInst === null) {
      return res.status(403).json({
        success: false,
        message: "Active admin authorization required.",
      });
    }

    const requestedInst = String(req.body?.institutionCode || "").trim().toUpperCase();
    const targetInst = scopedInst || requestedInst || "GLOBAL";

    const {
      attendanceThresholds,
      marksThresholds,
      assignmentThresholds,
      earlyWarningRules,
    } = req.body || {};

    const doc =
      (await AnalyticsSettings.findOne({ institutionCode: targetInst })) ||
      new AnalyticsSettings({ institutionCode: targetInst });

    if (attendanceThresholds) {
      doc.attendanceThresholds = {
        lowRiskMin: Number(attendanceThresholds.lowRiskMin ?? doc.attendanceThresholds.lowRiskMin),
        moderateRiskMin: Number(
          attendanceThresholds.moderateRiskMin ?? doc.attendanceThresholds.moderateRiskMin
        ),
      };
    }
    if (marksThresholds) {
      doc.marksThresholds = {
        lowRiskMin: Number(marksThresholds.lowRiskMin ?? doc.marksThresholds.lowRiskMin),
        moderateRiskMin: Number(
          marksThresholds.moderateRiskMin ?? doc.marksThresholds.moderateRiskMin
        ),
      };
    }
    if (assignmentThresholds) {
      doc.assignmentThresholds = {
        lowRiskMin: Number(assignmentThresholds.lowRiskMin ?? doc.assignmentThresholds.lowRiskMin),
        moderateRiskMin: Number(
          assignmentThresholds.moderateRiskMin ?? doc.assignmentThresholds.moderateRiskMin
        ),
      };
    }
    if (earlyWarningRules) {
      doc.earlyWarningRules = {
        repeatedMissedAssignmentsThreshold: Number(
          earlyWarningRules.repeatedMissedAssignmentsThreshold ??
            doc.earlyWarningRules.repeatedMissedAssignmentsThreshold
        ),
        performanceDeclineDelta: Number(
          earlyWarningRules.performanceDeclineDelta ??
            doc.earlyWarningRules.performanceDeclineDelta
        ),
        considerApprovedLeaveInAttendance:
          earlyWarningRules.considerApprovedLeaveInAttendance !== undefined
            ? Boolean(earlyWarningRules.considerApprovedLeaveInAttendance)
            : doc.earlyWarningRules.considerApprovedLeaveInAttendance,
      };
    }

    doc.updatedBy = req.admin?.id || req.user?.id || null;
    await doc.save();

    return res.status(200).json({
      success: true,
      message: "Analytics threshold settings updated successfully.",
      settings: doc,
    });
  } catch (error) {
    console.error("Update analytics settings error:", error);
    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }
    return res.status(500).json({
      success: false,
      message: "Failed to save analytics threshold settings.",
    });
  }
};

module.exports = {
  getMyStudentAnalytics,
  getParentChildAnalytics,
  getStudentAnalyticsById,
  getTeacherStudentsAnalytics,
  getAdminOverview,
  exportAdminAnalyticsCsv,
  generateRecommendationsEndpoint,
  getRiskAssessmentsScoped,
  runRiskAssessmentEvaluation,
  getAnalyticsSettingsEndpoint,
  updateAnalyticsSettingsEndpoint,
};
