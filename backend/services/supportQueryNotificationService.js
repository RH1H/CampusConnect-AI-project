const Notification = require("../models/Notification");

const mapPriorityToNotification = (priority) => {
  const lower = String(priority || "").toLowerCase();
  if (lower === "urgent" || lower === "high") return "high";
  if (lower === "low") return "low";
  return "medium";
};

const notifySupportQueryUpdate = async ({
  query,
  adminId = null,
  statusChanged = false,
  responseChanged = false,
  teacherAssignedChanged = false,
}) => {
  const result = {
    userNotified: false,
    teacherNotified: false,
  };

  if (!query) return result;

  const notificationPriority = mapPriorityToNotification(query.priority);

  // 1. Notify the user who raised the query on status change or admin response
  if ((statusChanged || responseChanged) && query.createdBy?.user) {
    try {
      let title = `Support Query Updated (${query.queryId})`;

      if (query.status === "Resolved") {
        title = `Support Query Resolved (${query.queryId})`;
      } else if (responseChanged) {
        title = `New Response on Query (${query.queryId})`;
      } else if (query.status === "In Progress") {
        title = `Support Query In Progress (${query.queryId})`;
      } else if (query.status === "Closed") {
        title = `Support Query Closed (${query.queryId})`;
      }

      const parts = [
        `Your support query "${query.subject}" is now marked as ${query.status}.`,
      ];

      if (query.adminResponse) {
        const preview =
          query.adminResponse.length > 220
            ? `${query.adminResponse.slice(0, 217)}...`
            : query.adminResponse;
        parts.push(`Admin Response: ${preview}`);
      }

      await Notification.create({
        recipient: query.createdBy.user,
        recipientModel: query.createdBy.userModel,
        recipientRole: query.createdBy.role,
        sender: adminId || null,
        senderModel: adminId ? "Admin" : "System",
        title,
        message: parts.join(" "),
        type: "system",
        channel: "in_app",
        deliveryStatus: "sent",
        isRead: false,
        institutionCode: query.institutionCode || "",
        priority: notificationPriority,
      });

      result.userNotified = true;
    } catch (err) {
      console.error("Support query user notification error:", err.message);
    }
  }

  // 2. Notify the assigned teacher when a query is assigned to them
  if (teacherAssignedChanged && query.assignedTeacher) {
    try {
      await Notification.create({
        recipient: query.assignedTeacher,
        recipientModel: "Teacher",
        recipientRole: "teacher",
        sender: adminId || null,
        senderModel: adminId ? "Admin" : "System",
        title: `Support Query Assigned (${query.queryId})`,
        message: `You have been assigned support query "${query.subject}" (${query.category}, Priority: ${query.priority}) submitted by ${query.createdBy?.name || "a user"} (${query.createdBy?.role || "portal user"}).`,
        type: "system",
        channel: "in_app",
        deliveryStatus: "sent",
        isRead: false,
        institutionCode: query.institutionCode || "",
        priority: notificationPriority,
      });

      result.teacherNotified = true;
    } catch (err) {
      console.error("Support query teacher notification error:", err.message);
    }
  }

  return result;
};

module.exports = {
  notifySupportQueryUpdate,
};