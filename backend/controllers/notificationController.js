const Notification = require("../models/Notification");

const resolveAuthIdentity = (req) => {
  if (req.teacher) {
    return {
      userId: req.teacher._id || req.teacher.id,
      role: "teacher",
    };
  }
  if (req.parentId) {
    return {
      userId: req.parentId,
      role: "parent",
    };
  }
  return {
    userId: req.user?.id || req.studentId || req.teacherId || req.parentId,
    role: req.user?.role || "student",
  };
};

/**
 * Get user notifications with pagination
 */
const getUserNotifications = async (req, res) => {
  try {
    const { userId, role } = resolveAuthIdentity(req);
    const { skip = 0, limit = 50, unreadOnly } = req.query;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const filter = {
      recipient: userId,
      recipientRole: role,
    };

    if (unreadOnly === "true") {
      filter.isRead = false;
    }

    const notifications = await Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip(parseInt(skip, 10))
      .limit(parseInt(limit, 10))
      .lean();

    const total = await Notification.countDocuments(filter);

    return res.status(200).json({
      success: true,
      notifications,
      total,
      hasMore: total > parseInt(skip, 10) + notifications.length,
    });
  } catch (error) {
    console.error("Get notifications error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch notifications",
    });
  }
};

/**
 * Mark notification as read
 */
const markAsRead = async (req, res) => {
  try {
    const { id } = req.params;
    const { userId, role } = resolveAuthIdentity(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const notification = await Notification.findOneAndUpdate(
      { _id: id, recipient: userId, recipientRole: role },
      { isRead: true, readAt: new Date() },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: "Notification not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Notification marked as read",
      notification,
    });
  } catch (error) {
    console.error("Mark as read error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to mark notification as read",
    });
  }
};

/**
 * Mark all notifications as read
 */
const markAllAsRead = async (req, res) => {
  try {
    const { userId, role } = resolveAuthIdentity(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    await Notification.updateMany(
      { recipient: userId, recipientRole: role, isRead: false },
      { isRead: true, readAt: new Date() }
    );

    return res.status(200).json({
      success: true,
      message: "All notifications marked as read",
    });
  } catch (error) {
    console.error("Mark all as read error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to mark all notifications as read",
    });
  }
};

/**
 * Get unread notification count
 */
const getUnreadCount = async (req, res) => {
  try {
    const { userId, role } = resolveAuthIdentity(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const count = await Notification.countDocuments({
      recipient: userId,
      recipientRole: role,
      isRead: false,
    });

    return res.status(200).json({
      success: true,
      count,
      unreadCount: count,
    });
  } catch (error) {
    console.error("Get unread count error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to get unread count",
    });
  }
};

module.exports = {
  getUserNotifications,
  markAsRead,
  markAllAsRead,
  getUnreadCount,
};