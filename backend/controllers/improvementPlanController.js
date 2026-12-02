const ImprovementPlan = require("../models/ImprovementPlan");
const Student = require("../models/Student");
const StudentRiskAssessment = require("../models/StudentRiskAssessment");

/**
 * Get or create improvement plan for student
 */
const getOrCreatePlan = async (req, res) => {
  try {
    const studentId = req.user?.id || req.studentId || req.params?.studentId;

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

    let plan = await ImprovementPlan.findOne({
      student: studentId,
    }).populate("progressUpdates");

    if (!plan) {
      plan = await ImprovementPlan.create({
        student: studentId,
        studentId: student.studentId,
        issues: [],
        aiRecommendations: [],
        goals: [],
        teacherResponsibilities: [],
        parentResponsibilities: [],
        studentResponsibilities: [],
        progressUpdates: [{
          date: new Date(),
          percentage: 0,
          notes: "Plan initialized",
          updatedBy: "system",
        }],
        overallStatus: "in_progress",
      });
    }

    return res.status(200).json({
      success: true,
      plan,
    });
  } catch (error) {
    console.error("Get or create plan error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to get improvement plan",
    });
  }
};

/**
 * Get improvement plan by student
 */
const getPlan = async (req, res) => {
  try {
    const { studentId } = req.params;

    const plan = await ImprovementPlan.findOne({
      student: studentId,
    });

    if (!plan) {
      return res.status(404).json({
        success: false,
        message: "Improvement plan not found",
      });
    }

    return res.status(200).json({
      success: true,
      plan,
    });
  } catch (error) {
    console.error("Get plan error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch improvement plan",
    });
  }
};

/**
 * Update improvement plan
 */
const updatePlan = async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;
    const updater = req.user || req.teacher || req.parent;

    const plan = await ImprovementPlan.findById(id);
    if (!plan) {
      return res.status(404).json({
        success: false,
        message: "Improvement plan not found",
      });
    }

    // Update allowed fields
    if (updates.issues) plan.issues = updates.issues;
    if (updates.aiRecommendations) plan.aiRecommendations = updates.aiRecommendations;
    if (updates.goals) plan.goals = updates.goals;
    if (updates.teacherResponsibilities) plan.teacherResponsibilities = updates.teacherResponsibilities;
    if (updates.parentResponsibilities) plan.parentResponsibilities = updates.parentResponsibilities;
    if (updates.studentResponsibilities) plan.studentResponsibilities = updates.studentResponsibilities;
    if (updates.overallStatus) plan.overallStatus = updates.overallStatus;

    // Add progress update if provided
    if (updates.newProgress) {
      plan.progressUpdates.push({
        date: new Date(),
        percentage: updates.newProgress.percentage,
        notes: updates.newProgress.notes,
        updatedBy: updater.role || updater.role,
      });
    }

    // Recalculate completion percentage
    const completedGoals = plan.goals.filter((g) => g.completed).length;
    const totalGoals = plan.goals.length;
    plan.completionPercentage = totalGoals > 0 ? (completedGoals / totalGoals) * 100 : 0;

    if (plan.completionPercentage >= 100) {
      plan.overallStatus = "completed";
    }

    await plan.save();

    return res.status(200).json({
      success: true,
      message: "Improvement plan updated successfully",
      plan,
    });
  } catch (error) {
    console.error("Update plan error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update improvement plan",
    });
  }
};

/**
 * Add comment to improvement plan
 */
const addComment = async (req, res) => {
  try {
    const { id } = req.params;
    const { content } = req.body;
    const commenter = req.user || req.teacher || req.parent;

    const plan = await ImprovementPlan.findById(id);
    if (!plan) {
      return res.status(404).json({
        success: false,
        message: "Improvement plan not found",
      });
    }

    plan.comments.push({
      author: commenter.role || commenter.role,
      authorName: commenter.name || `${commenter.firstName || ""} ${commenter.lastName || ""}`.trim(),
      content,
      createdAt: new Date(),
    });

    await plan.save();

    return res.status(200).json({
      success: true,
      message: "Comment added successfully",
      plan,
    });
  } catch (error) {
    console.error("Add comment error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to add comment",
    });
  }
};

/**
 * Generate AI recommendations for improvement plan
 */
const generateAIRecommendations = async (req, res) => {
  try {
    const { studentId } = req.params;

    const riskAssessment = await StudentRiskAssessment.findOne({ student: studentId });
    if (!riskAssessment) {
      return res.status(404).json({
        success: false,
        message: "No risk assessment found for this student",
      });
    }

    const recommendations = [];

    // Generate recommendations based on risk factors
    riskAssessment.reasons.forEach((reason) => {
      if (reason.category === "attendance" && reason.weight > 0.3) {
        recommendations.push({
          priority: "high",
          action: "Implement daily attendance routine with parent supervision",
          responsible: "parent",
        });
        recommendations.push({
          priority: "high",
          action: "Schedule weekly check-ins with student",
          responsible: "teacher",
        });
      }

      if (reason.category === "grades" && reason.weight > 0.25) {
        recommendations.push({
          priority: "high",
          action: "Provide additional practice materials for weak subjects",
          responsible: "teacher",
        });
        recommendations.push({
          priority: "medium",
          action: "Review homework completion daily",
          responsible: "parent",
        });
      }

      if (reason.category === "assignments" && reason.weight > 0.2) {
        recommendations.push({
          priority: "high",
          action: "Set up a dedicated homework station",
          responsible: "parent",
        });
        recommendations.push({
          priority: "medium",
          action: "Create weekly assignment checklist",
          responsible: "student",
        });
      }
    });

    return res.status(200).json({
      success: true,
      recommendations,
    });
  } catch (error) {
    console.error("Generate AI recommendations error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to generate recommendations",
    });
  }
};

/**
 * Get improvement plans for student (all in institutional view)
 */
const getPlansByInstitution = async (req, res) => {
  try {
    const { institutionCode } = req.params || {};
    const { status } = req.query;

    const filter = {};
    if (institutionCode) {
      filter.institutionCode = institutionCode;
    }
    if (status) {
      filter.overallStatus = status;
    }

    const plans = await ImprovementPlan.find(filter)
      .populate("student", "studentId firstName lastName course department academicYear")
      .sort({ completionPercentage: -1, updatedAt: -1 });

    return res.status(200).json({
      success: true,
      count: plans.length,
      plans,
    });
  } catch (error) {
    console.error("Get plans error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch improvement plans",
    });
  }
};

module.exports = {
  getOrCreatePlan,
  getPlan,
  updatePlan,
  addComment,
  generateAIRecommendations,
  getPlansByInstitution,
};