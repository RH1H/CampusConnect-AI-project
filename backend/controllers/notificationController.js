const Notification = require("../models/Notification");
const {
  retryFailedNotifications,
  syncSmsDeliveryStatus,
  processTextbeeStatusWebhook,
  processPlivoStatusWebhook,
} = require("../services/notificationService");

const exactRegex = (value) =>
  new RegExp(
    `^${String(value ?? "")
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
    "i"
  );

const IN_APP_CHANNEL_FILTER = {
  $or: [{ channel: "in_app" }, { channel: { $exists: false } }],
};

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
      ...IN_APP_CHANNEL_FILTER,
    };

    if (unreadOnly === "true") {
      filter.isRead = false;
    }

    const parsedSkip = Math.max(parseInt(skip, 10) || 0, 0);
    const parsedLimit = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 100);

    const notifications = await Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip(parsedSkip)
      .limit(parsedLimit)
      .lean();

    const total = await Notification.countDocuments(filter);

    return res.status(200).json({
      success: true,
      notifications,
      total,
      hasMore: total > parsedSkip + notifications.length,
    });
  } catch (error) {
    console.error("Get notifications error:", error?.code || "FETCH_ERROR");
    return res.status(500).json({
      success: false,
      message: "Failed to fetch notifications",
    });
  }
};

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
      {
        _id: id,
        recipient: userId,
        recipientRole: role,
        ...IN_APP_CHANNEL_FILTER,
      },
      { isRead: true, readAt: new Date() },
      { returnDocument: "after" }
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
    console.error("Mark as read error:", error?.code || "UPDATE_ERROR");
    return res.status(500).json({
      success: false,
      message: "Failed to mark notification as read",
    });
  }
};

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
      {
        recipient: userId,
        recipientRole: role,
        isRead: false,
        ...IN_APP_CHANNEL_FILTER,
      },
      { isRead: true, readAt: new Date() }
    );

    return res.status(200).json({
      success: true,
      message: "All notifications marked as read",
    });
  } catch (error) {
    console.error("Mark all as read error:", error?.code || "UPDATE_ERROR");
    return res.status(500).json({
      success: false,
      message: "Failed to mark all notifications as read",
    });
  }
};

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
      ...IN_APP_CHANNEL_FILTER,
    });

    return res.status(200).json({
      success: true,
      count,
      unreadCount: count,
    });
  } catch (error) {
    console.error("Get unread count error:", error?.code || "COUNT_ERROR");
    return res.status(500).json({
      success: false,
      message: "Failed to get unread count",
    });
  }
};

const getSmsDeliveryLogs = async (req, res) => {
  try {
    const institutionCode = req.teacher?.institutionCode;
    if (!institutionCode) {
      return res.status(403).json({
        success: false,
        message: "Teacher institution access required.",
      });
    }

    const { status, date, limit = 50 } = req.query;
    const filter = {
      type: "attendance",
      channel: "sms",
      institutionCode: exactRegex(institutionCode),
    };

    if (
      status &&
      ["pending", "accepted", "sent", "delivered", "failed", "skipped"].includes(
        status
      )
    ) {
      filter.deliveryStatus = status;
    }

    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      filter["deliveryMeta.attendanceDate"] = date;
    }

    const parsedLimit = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 100);

    const logs = await Notification.find(filter)
      .select(
        "_id deliveryStatus relatedStudent relatedAttendance deliveryMeta createdAt updatedAt"
      )
      .populate("relatedStudent", "studentId firstName lastName")
      .sort({ createdAt: -1 })
      .limit(parsedLimit)
      .lean();

    return res.status(200).json({
      success: true,
      total: logs.length,
      logs,
    });
  } catch (error) {
    console.error("Get SMS delivery logs error:", error?.code || "FETCH_ERROR");
    return res.status(500).json({
      success: false,
      message: "Failed to load SMS delivery logs.",
    });
  }
};

const syncSmsStatuses = async (req, res) => {
  try {
    const institutionCode = req.teacher?.institutionCode;
    if (!institutionCode) {
      return res.status(403).json({
        success: false,
        message: "Teacher institution access required.",
      });
    }

    const notificationIds = Array.isArray(req.body?.notificationIds)
      ? req.body.notificationIds
      : undefined;

    const stats = await syncSmsDeliveryStatus({
      institutionCode,
      notificationIds,
    });

    return res.status(200).json({
      success: true,
      message: "SMS delivery statuses synchronized.",
      stats,
    });
  } catch (error) {
    console.error("Sync SMS statuses error:", error?.code || "SYNC_ERROR");
    return res.status(500).json({
      success: false,
      message: "Failed to synchronize SMS statuses.",
    });
  }
};

const retryFailedSmsNotifications = async (req, res) => {
  try {
    const institutionCode = req.teacher?.institutionCode;
    if (!institutionCode) {
      return res.status(403).json({
        success: false,
        message: "Teacher institution access required.",
      });
    }

    const notificationIds = Array.isArray(req.body?.notificationIds)
      ? req.body.notificationIds
      : undefined;

    const stats = await retryFailedNotifications({
      institutionCode,
      notificationIds,
      channels: ["sms"],
    });

    return res.status(200).json({
      success: true,
      message: "Failed SMS retry run completed.",
      stats,
    });
  } catch (error) {
    console.error("Retry failed SMS error:", error?.code || "RETRY_ERROR");
    return res.status(500).json({
      success: false,
      message: "Failed to retry SMS notifications.",
    });
  }
};

const handleTextbeeStatusWebhook = async (req, res) => {
  try {
    const result = await processTextbeeStatusWebhook(req.body || {});
    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    console.error("Textbee status webhook error:", error?.code || "WEBHOOK_ERROR");
    return res.status(500).json({
      success: false,
      message: "Failed to process SMS status callback.",
    });
  }
};

const handlePlivoStatusWebhook = async (req, res) => {
  try {
    const payload = { ...(req.query || {}), ...(req.body || {}) };
    const result = await processPlivoStatusWebhook(payload);
    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    console.error("Plivo status webhook error:", error?.code || "WEBHOOK_ERROR");
    return res.status(500).json({
      success: false,
      message: "Failed to process SMS status callback.",
    });
  }
};

module.exports = {
  getUserNotifications,
  markAsRead,
  markAllAsRead,
  getUnreadCount,
  getSmsDeliveryLogs,
  syncSmsStatuses,
  retryFailedSmsNotifications,
  handleTextbeeStatusWebhook,
  handlePlivoStatusWebhook,
};