/**
 * Notification Service
 *
 * Generates and manages notifications for students, parents, teachers, and admins.
 * Supports email integration and in-app notifications.
 */

const Notification = require("../models/Notification");

const notificationService = {
  /**
   * Create a notification
   */
  createNotification: async (notificationData) => {
    try {
      const notification = await Notification.create(notificationData);
      return notification;
    } catch (error) {
      console.error("Notification creation error:", error);
      return null;
    }
  },

  /**
   * Send absence notification to parent
   */
  sendAbsenceNotification: async (parent, student, absenceDate) => {
    const notification = await Notification.create({
      recipient: parent._id,
      recipientModel: "Parent",
      recipientRole: "parent",
      title: "Absence Alert",
      message: `${student.firstName} ${student.lastName} was absent on ${absenceDate}. Please follow up with the school if needed.`,
      type: "attendance",
      relatedStudent: student._id,
      institutionCode: student.institutionCode,
      priority: "high",
    });
    return notification;
  },

  /**
   * Send missing assignment notification
   */
  sendMissingAssignmentNotification: async (parent, student, assignment) => {
    const notification = await Notification.create({
      recipient: parent._id,
      recipientModel: "Parent",
      recipientRole: "parent",
      title: "Missing Assignment",
      message: `Assignment "${assignment.title}" is due on ${assignment.deadline}. Please help ${student.firstName} complete it on time.`,
      type: "assignment",
      relatedStudent: student._id,
      relatedAssignment: assignment._id,
      institutionCode: student.institutionCode,
      priority: "medium",
    });
    return notification;
  },

  /**
   * Send new result notification
   */
  sendNewResultNotification: async (parent, student, result) => {
    const notification = await Notification.create({
      recipient: parent._id,
      recipientModel: "Parent",
      recipientRole: "parent",
      title: "New Examination Result",
      message: `${student.firstName} ${student.lastName} scored ${result.percentage}% in ${result.assessment || "an assessment"}.`,
      type: "result",
      relatedStudent: student._id,
      institutionCode: student.institutionCode,
      priority: "high",
    });
    return notification;
  },

  /**
   * Send performance decline notification
   */
  sendPerformanceDeclineNotification: async (parent, student, previous, current) => {
    const notification = await Notification.create({
      recipient: parent._id,
      recipientModel: "Parent",
      recipientRole: "parent",
      title: "Performance Alert",
      message: `${student.firstName}'s performance has declined from ${previous}% to ${current}%. Please discuss study habits with them.`,
      type: "result",
      relatedStudent: student._id,
      institutionCode: student.institutionCode,
      priority: "high",
    });
    return notification;
  },

  /**
   * Send assignment notification to student
   */
  sendAssignmentNotification: async (student, assignment) => {
    const notification = await Notification.create({
      recipient: student._id,
      recipientModel: "Student",
      recipientRole: "student",
      title: "New Assignment",
      message: `Assignment "${assignment.title}" for ${assignment.subject} is due on ${assignment.submissionDeadline}.`,
      type: "assignment",
      relatedAssignment: assignment._id,
      institutionCode: student.institutionCode,
      priority: "medium",
    });
    return notification;
  },

  /**
   * Send announcement to all in institution
   */
  sendAnnouncement: async (recipients, title, message, type = "announcement") => {
    const notifications = [];

    for (const recipient of recipients) {
      const notification = await Notification.create({
        recipient: recipient._id || recipient,
        recipientModel: recipient.model || "Student",
        recipientRole: recipient.role || "student",
        title,
        message,
        type,
        institutionCode: recipient.institutionCode,
        priority: "low",
      });
      notifications.push(notification);
    }

    return notifications;
  },

  /**
   * Mark notification as read
   */
  markAsRead: async (notificationId) => {
    await Notification.findByIdAndUpdate(notificationId, {
      isRead: true,
      readAt: new Date(),
    });
  },

  /**
   * Get unread notifications for user
   */
  getUnreadNotifications: async (userId, role) => {
    return await Notification.find({
      recipient: userId,
      recipientRole: role,
      isRead: false,
    }).sort({ createdAt: -1 });
  },

  /**
   * Get all notifications for user
   */
  getUserNotifications: async (userId, role, skip = 0, limit = 50) => {
    return await Notification.find({
      recipient: userId,
      recipientRole: role,
    })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);
  }
};

module.exports = notificationService;