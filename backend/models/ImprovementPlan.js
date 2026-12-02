const mongoose = require("mongoose");

/*
 * Improvement Plan model for collaborative student improvement plans.
 * Teachers and parents can work together to create and track
 * improvement goals for struggling students.
 */
const improvementPlanSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: true,
    },
    studentId: {
      type: String,
      required: true,
      trim: true,
    },
    institutionCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    issues: [{
      category: {
        type: String,
        enum: ["academic", "attendance", "behavior", "assignment_completion", "other"],
        required: true,
      },
      description: {
        type: String,
        trim: true,
      },
    }],
    aiRecommendations: [{
      type: String,
      trim: true,
    }],
    goals: [{
      title: {
        type: String,
        required: true,
        trim: true,
      },
      description: {
        type: String,
        trim: true,
      },
      targetDate: {
        type: Date,
        required: true,
      },
      completedOn: {
        type: Date,
        default: null,
      },
      status: {
        type: String,
        enum: ["pending", "in_progress", "completed", "cancelled"],
        default: "pending",
      },
      assignedTo: {
        type: String,
        enum: ["teacher", "parent", "student"],
        required: true,
      },
      completed: {
        type: Boolean,
        default: false,
      },
    }],
    teacherResponsibilities: [{
      type: String,
      trim: true,
    }],
    parentResponsibilities: [{
      type: String,
      trim: true,
    }],
    studentResponsibilities: [{
      type: String,
      trim: true,
    }],
    progressUpdates: [{
      date: {
        type: Date,
        required: true,
      },
      percentage: {
        type: Number,
        required: true,
        min: 0,
        max: 100,
      },
      notes: {
        type: String,
        trim: true,
      },
      updatedBy: {
        type: String,
        enum: ["teacher", "parent", "student"],
        required: true,
      },
    }],
    comments: [{
      author: {
        type: String,
        enum: ["teacher", "parent", "student"],
        required: true,
      },
      authorName: {
        type: String,
        trim: true,
      },
      content: {
        type: String,
        trim: true,
      },
      createdAt: {
        type: Date,
        default: Date.now,
      },
    }],
    followUpMeetings: [{
      scheduledDate: Date,
      meetingDate: Date,
      notes: String,
      outcome: String,
    }],
    overallStatus: {
      type: String,
      enum: ["in_progress", "completed", "cancelled"],
      default: "in_progress",
    },
    completionPercentage: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

improvementPlanSchema.index({ student: 1, institutionCode: 1 });
improvementPlanSchema.index({ overallStatus: 1, completionPercentage: -1 });

module.exports = mongoose.model("ImprovementPlan", improvementPlanSchema);