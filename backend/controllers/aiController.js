const Student = require("../models/Student");
const Teacher = require("../models/Teacher");
const Parent = require("../models/Parent");
const Institution = require("../models/Institution");
const Assignment = require("../models/Assignment");

const Attendance = require("../models/Attendance");
const Result = require("../models/Result");
const Submission = require("../models/Submission");
const StudentRiskAssessment = require("../models/StudentRiskAssessment");
const ImprovementPlan = require("../models/ImprovementPlan");

const aiService = require("../services/aiService");

const exactRegex = (value) =>
  new RegExp(
    `^${String(value ?? "")
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
    "i"
  );

/**
 * Get student analytics dashboard data
 */
const getStudentAnalytics = async (req, res) => {
  try {
    const studentId =
      req.user?.id || req.studentId || req.params?.studentId;

    const institutionCode =
      req.teacher?.institutionCode ||
      req.user?.institutionCode ||
      req.institutionCode;

    if (!studentId) {
      return res.status(400).json({
        success: false,
        message: "Student ID is required",
      });
    }

    const student = await Student.findById(studentId);

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student not found",
      });
    }

    const attendanceRecords = await Attendance.find({
      "records.student": student._id,
      institutionCode: institutionCode || student.institutionCode,
    }).select("date records");

    let totalSessions = 0;
    let presentCount = 0;

    attendanceRecords.forEach((record) => {
      record.records.forEach((attendanceRecord) => {
        if (
          attendanceRecord.student &&
          attendanceRecord.student.toString() === student._id.toString()
        ) {
          totalSessions++;

          if (attendanceRecord.status === "Present") {
            presentCount++;
          }
        }
      });
    });

    const attendancePercentage =
      totalSessions > 0
        ? (presentCount / totalSessions) * 100
        : 0;

    const results = await Result.find({
      student: student._id,
      institutionCode: institutionCode || student.institutionCode,
    });

    const resultStats = {
      count: results.length,
      avgPercentage: 0,
      grades: {},
    };

    if (results.length > 0) {
      let totalPercentage = 0;

      results.forEach((result) => {
        totalPercentage += Number(result.percentage) || 0;

        const grade = result.grade || "Unknown";

        resultStats.grades[grade] =
          (resultStats.grades[grade] || 0) + 1;
      });

      resultStats.avgPercentage = Number(
        (totalPercentage / results.length).toFixed(2)
      );
    }

    const submissions = await Submission.find({
      student: student._id,
    });

    const assignmentStats = {
      total: submissions.length,
      submitted: submissions.filter(
        (submission) => submission.submittedAt
      ).length,
      pending: submissions.filter(
        (submission) => !submission.submittedAt
      ).length,
      completionRate: 0,
    };

    assignmentStats.completionRate =
      assignmentStats.total > 0
        ? Number(
            (
              (assignmentStats.submitted / assignmentStats.total) *
              100
            ).toFixed(2)
          )
        : 0;

    const riskAssessment = await StudentRiskAssessment.findOne({
      student: student._id,
    }).sort({ updatedAt: -1 });

    const improvementPlan = await ImprovementPlan.findOne({
      student: student._id,
    });

    return res.status(200).json({
      success: true,

      studentInfo: {
        studentId: student.studentId,
        name: `${student.firstName} ${student.lastName}`,
        course: student.course,
        department: student.department,
        academicYear: student.academicYear,
        semester: student.semester,
        section: student.section,
      },

      attendance: {
        percentage: Number(attendancePercentage.toFixed(1)),
        totalSessions,
        presentCount,
        absentCount: totalSessions - presentCount,
      },

      results: resultStats,
      assignments: assignmentStats,
      riskAssessment,
      improvementPlan,
    });
  } catch (error) {
    console.error("Get student analytics error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch student analytics",
    });
  }
};

/**
 * Get all students with risk assessment
 */
const getStudentsWithRiskAssessment = async (req, res) => {
  try {
    const institutionCode =
      req.teacher?.institutionCode ||
      req.user?.institutionCode ||
      req.institutionCode;

    const { riskLevel } = req.query;

    const filter = {};

    if (institutionCode) {
      filter.institutionCode = exactRegex(institutionCode);
    }

    const riskStudents = await StudentRiskAssessment.find(filter)
      .populate(
        "student",
        "studentId firstName lastName course department academicYear semester section email"
      )
      .sort({ riskScore: -1 });

    const filteredStudents = riskLevel
      ? riskStudents.filter(
          (assessment) =>
            assessment.riskLevel === riskLevel
        )
      : riskStudents;

    return res.status(200).json({
      success: true,
      count: filteredStudents.length,
      students: filteredStudents,
    });
  } catch (error) {
    console.error("Get risk students error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch students with risk assessment",
    });
  }
};

/**
 * Run risk assessment update for all students
 */
const updateRiskAssessments = async (req, res) => {
  try {
    const institutionCode =
      req.body?.institutionCode ||
      req.teacher?.institutionCode ||
      req.user?.institutionCode ||
      req.institutionCode;

    const studentFilter = institutionCode
      ? { institutionCode: exactRegex(institutionCode) }
      : {};

    const students = await Student.find(studentFilter).select(
      "_id studentId institutionCode"
    );

    let updatedCount = 0;

    for (const student of students) {
      const code = institutionCode || student.institutionCode;
      const assessment = await aiService.assessStudentRisk(
        student._id,
        code
      );

      if (assessment) {
        await StudentRiskAssessment.findOneAndUpdate(
          {
            student: student._id,
          },
          {
            ...assessment,
            student: student._id,
            institutionCode: code,
          },
          {
            upsert: true,
            new: true,
            runValidators: true,
          }
        );

        updatedCount++;
      }
    }

    return res.status(200).json({
      success: true,
      message: `Risk assessments updated for ${updatedCount} students`,
      updatedCount,
    });
  } catch (error) {
    console.error("Update risk assessments error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update risk assessments",
    });
  }
};

/**
 * Get platform-wide analytics (Admin)
 */
const getPlatformAnalytics = async (req, res) => {
  try {
    const [
      totalStudents,
      totalTeachers,
      totalParents,
      totalInstitutions,
      totalAssessments,
      totalAssignments,
      totalSubmissions,
      riskStats,
    ] = await Promise.all([
      Student.countDocuments(),
      Teacher.countDocuments(),
      Parent.countDocuments(),
      Institution.countDocuments(),
      Result.countDocuments(),
      Assignment.countDocuments(),
      Submission.countDocuments(),

      StudentRiskAssessment.aggregate([
        {
          $group: {
            _id: "$riskLevel",
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const riskDistribution = {
      low:
        riskStats.find((item) => item._id === "low")?.count || 0,

      medium:
        riskStats.find((item) => item._id === "medium")?.count || 0,

      high:
        riskStats.find((item) => item._id === "high")?.count || 0,
    };

    return res.status(200).json({
      success: true,

      summary: {
        totalStudents,
        totalTeachers,
        totalParents,
        totalInstitutions,
        totalAssessments,
        totalAssignments,
        totalSubmissions,
        highRiskStudents: riskDistribution.high,
      },

      riskDistribution,
    });
  } catch (error) {
    console.error("Get platform analytics error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch platform analytics",
    });
  }
};

module.exports = {
  getStudentAnalytics,
  getStudentsWithRiskAssessment,
  updateRiskAssessments,
  getPlatformAnalytics,
};