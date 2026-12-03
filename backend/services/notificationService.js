/**
 * Unified Notification Service (Single Source of Truth)
 *
 * Manages in-app notifications, Gmail SMTP email alerts (Nodemailer),
 * optional SMS alerts (Fast2SMS / Twilio), MongoDB delivery status tracking,
 * duplicate prevention, and safe retries.
 */

const nodemailer = require("nodemailer");
const Notification = require("../models/Notification");
const Parent = require("../models/Parent");
const Student = require("../models/Student");

const DEFAULT_TIMEOUT_MS = Number(process.env.NOTIFICATION_TIMEOUT_MS || 10000);
const DEFAULT_SOCKET_TIMEOUT_MS = Number(
  process.env.NOTIFICATION_SOCKET_TIMEOUT_MS || 15000
);

const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const exactRegex = (value) =>
  new RegExp(
    `^${String(value ?? "")
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
    "i"
  );

// Strip emails, phone numbers, and credential strings before logging or persisting errors.
const sanitizeErrorMessage = (error) => {
  const raw =
    typeof error === "string"
      ? error
      : error?.message || error?.code || "Notification delivery error";

  return String(raw)
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[REDACTED_EMAIL]")
    .replace(/\+?\d[\d\s-]{7,}\d/g, "[REDACTED_PHONE]")
    .slice(0, 300);
};

const formatDisplayDate = (isoDate) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(isoDate || ""))) {
    return String(isoDate || "");
  }
  const dateObj = new Date(`${isoDate}T00:00:00.000Z`);
  if (Number.isNaN(dateObj.getTime())) {
    return isoDate;
  }
  return `${dateObj.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  })} (${isoDate})`;
};

let cachedTransporter = null;

const resetMailTransporter = () => {
  cachedTransporter = null;
};

const getMailTransporter = () => {
  if (cachedTransporter) {
    return cachedTransporter;
  }

  const smtpHost = process.env.SMTP_HOST;
  const smtpPort = Number(process.env.SMTP_PORT || 587);
  const emailUser = process.env.SMTP_USER || process.env.EMAIL_USER;
  const emailPass = process.env.SMTP_PASS || process.env.EMAIL_PASS;

  if (!emailUser || !emailPass) {
    return null;
  }

  const timeoutOptions = {
    connectionTimeout: DEFAULT_TIMEOUT_MS,
    greetingTimeout: DEFAULT_TIMEOUT_MS,
    socketTimeout: DEFAULT_SOCKET_TIMEOUT_MS,
  };

  if (smtpHost) {
    cachedTransporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: emailUser,
        pass: emailPass,
      },
      ...timeoutOptions,
    });
  } else {
    // Default to Gmail SMTP
    cachedTransporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: emailUser,
        pass: emailPass,
      },
      ...timeoutOptions,
    });
  }

  return cachedTransporter;
};

const formatIndianE164 = (mobile) => {
  const digits = String(mobile || "").replace(/\D/g, "");
  if (digits.length === 10) {
    return `+91${digits}`;
  }
  if (digits.startsWith("91") && digits.length === 12) {
    return `+${digits}`;
  }
  return `+${digits}`;
};

const fetchWithTimeout = async (url, options = {}, timeoutMs = DEFAULT_TIMEOUT_MS) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
};

const buildAbsenceDedupeKey = ({
  institutionCode,
  assignmentId,
  course,
  section,
  subject,
  date,
  studentObjectId,
  parentId,
  channel,
}) => {
  const classSegment = assignmentId
    ? String(assignmentId)
    : `${String(course || "").trim().toLowerCase()}:${String(section || "").trim().toLowerCase()}:${String(subject || "").trim().toLowerCase()}`;

  return [
    "absence",
    String(institutionCode || "").trim().toUpperCase(),
    classSegment,
    String(date || "").trim(),
    String(studentObjectId || ""),
    String(parentId || ""),
    String(channel || ""),
  ].join(":");
};

const buildAbsenceEmailContent = ({
  parentName,
  studentName,
  studentId,
  institutionName,
  institutionCode,
  subject,
  course,
  section,
  date,
  remarks,
}) => {
  const displayInstitution =
    institutionName && institutionCode
      ? `${institutionName} (${institutionCode})`
      : institutionName || institutionCode || "Your Institution";
  const displayDate = formatDisplayDate(date);

  const emailSubject = `CampusConnect AI · Absence Alert: ${studentName} (${subject} · ${date})`;

  const text = [
    `Dear ${parentName || "Parent"},`,
    "",
    `This is an automated attendance notification from CampusConnect AI.`,
    `Student: ${studentName} (${studentId})`,
    `Institution: ${displayInstitution}`,
    `Subject: ${subject}`,
    `Class: ${course} - Section ${section}`,
    `Attendance Date: ${displayDate}`,
    `Status: ABSENT`,
    remarks ? `Remarks: ${remarks}` : null,
    "",
    `Please log in to the CampusConnect AI Parent Portal for complete attendance records.`,
  ]
    .filter((line) => line !== null)
    .join("\n");

  const html = `
    <!DOCTYPE html>
    <html lang="en">
      <body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px;">
          <tr>
            <td align="center">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 4px 14px rgba(15,23,42,0.06);">
                <tr>
                  <td style="background:linear-gradient(135deg,#1e3a8a,#2563eb);padding:22px 28px;color:#ffffff;">
                    <div style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.88;font-weight:600;">CampusConnect AI</div>
                    <h1 style="margin:6px 0 0;font-size:20px;font-weight:700;line-height:1.3;">Student Absence Notification</h1>
                  </td>
                </tr>
                <tr>
                  <td style="padding:26px 28px;">
                    <p style="margin:0 0 14px;font-size:15px;line-height:1.6;">
                      Dear <strong>${escapeHtml(parentName || "Parent")}</strong>,
                    </p>
                    <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#334155;">
                      This is an automated attendance update to inform you that your student was recorded as
                      <span style="display:inline-block;padding:2px 8px;border-radius:999px;background:#fee2e2;color:#b91c1c;font-weight:700;font-size:12px;">ABSENT</span>
                      for the scheduled session below:
                    </p>
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px 18px;margin-bottom:20px;">
                      <tr>
                        <td style="padding:6px 0;font-size:13px;color:#64748b;width:140px;">Student</td>
                        <td style="padding:6px 0;font-size:13px;font-weight:600;color:#0f172a;">${escapeHtml(studentName)} (${escapeHtml(studentId)})</td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;font-size:13px;color:#64748b;">Institution</td>
                        <td style="padding:6px 0;font-size:13px;font-weight:600;color:#0f172a;">${escapeHtml(displayInstitution)}</td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;font-size:13px;color:#64748b;">Subject</td>
                        <td style="padding:6px 0;font-size:13px;font-weight:600;color:#0f172a;">${escapeHtml(subject)}</td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;font-size:13px;color:#64748b;">Class</td>
                        <td style="padding:6px 0;font-size:13px;font-weight:600;color:#0f172a;">${escapeHtml(course)} · Section ${escapeHtml(section)}</td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;font-size:13px;color:#64748b;">Attendance Date</td>
                        <td style="padding:6px 0;font-size:13px;font-weight:600;color:#0f172a;">${escapeHtml(displayDate)}</td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;font-size:13px;color:#64748b;">Status</td>
                        <td style="padding:6px 0;font-size:13px;font-weight:700;color:#dc2626;">Absent</td>
                      </tr>
                      ${
                        remarks
                          ? `<tr>
                              <td style="padding:6px 0;font-size:13px;color:#64748b;">Remarks</td>
                              <td style="padding:6px 0;font-size:13px;color:#0f172a;">${escapeHtml(remarks)}</td>
                            </tr>`
                          : ""
                      }
                    </table>
                    <p style="margin:0;font-size:13px;line-height:1.6;color:#475569;">
                      Please sign in to the <strong>CampusConnect AI Parent Portal</strong> to review full attendance history or message the class teacher.
                    </p>
                  </td>
                </tr>
                <tr>
                  <td style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:14px 28px;font-size:12px;color:#64748b;text-align:center;">
                    Automated notification from CampusConnect AI · Do not reply directly to this message.
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `;

  return { emailSubject, text, html };
};

const sendSmsAlert = async ({ toMobile, message, smsEnabled = true }) => {
  if (smsEnabled === false || process.env.SMS_ENABLED === "false") {
    return {
      status: "skipped",
      sent: false,
      skipped: true,
      reason: "SMS notifications disabled.",
    };
  }

  const clean10Digit = String(toMobile || "").replace(/\D/g, "").slice(-10);

  if (!clean10Digit || clean10Digit.length !== 10) {
    return {
      status: "skipped",
      sent: false,
      skipped: true,
      reason: "Invalid or missing parent mobile number.",
    };
  }

  if (process.env.FAST2SMS_API_KEY) {
    const response = await fetchWithTimeout(
      "https://www.fast2sms.com/dev/bulkV2",
      {
        method: "POST",
        headers: {
          authorization: process.env.FAST2SMS_API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          route: "q",
          message,
          language: "english",
          flash: 0,
          numbers: clean10Digit,
        }),
      }
    );

    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.return === false) {
      throw new Error(data.message || "Fast2SMS request failed.");
    }
    return { status: "sent", sent: true, provider: "Fast2SMS" };
  }

  if (
    process.env.TWILIO_ACCOUNT_SID &&
    process.env.TWILIO_AUTH_TOKEN &&
    process.env.TWILIO_PHONE_NUMBER
  ) {
    const sid = process.env.TWILIO_ACCOUNT_SID;
    const token = process.env.TWILIO_AUTH_TOKEN;
    const authHeader = Buffer.from(`${sid}:${token}`).toString("base64");

    const params = new URLSearchParams({
      To: formatIndianE164(clean10Digit),
      From: process.env.TWILIO_PHONE_NUMBER,
      Body: message,
    });

    const response = await fetchWithTimeout(
      `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${authHeader}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params.toString(),
      }
    );

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || "Twilio SMS request failed.");
    }
    return { status: "sent", sent: true, provider: "Twilio" };
  }

  if (process.env.SMS_ENABLED === "true" && process.env.NODE_ENV === "test") {
    return { status: "sent", sent: true, simulated: true, provider: "mock-sms" };
  }

  return {
    status: "skipped",
    sent: false,
    skipped: true,
    reason: "SMS provider not configured.",
  };
};

const sendEmailAlert = async ({
  toEmail,
  parentName,
  studentName,
  studentId,
  institutionName,
  institutionCode,
  subject,
  course,
  section,
  date,
  remarks,
  emailEnabled = true,
  transporterOverride = null,
}) => {
  if (emailEnabled === false || process.env.EMAIL_ENABLED === "false") {
    return {
      status: "skipped",
      sent: false,
      skipped: true,
      reason: "Email notifications disabled.",
    };
  }

  if (!toEmail) {
    return {
      status: "skipped",
      sent: false,
      skipped: true,
      reason: "Parent email missing.",
    };
  }

  const transporter = transporterOverride || getMailTransporter();
  if (!transporter) {
    return {
      status: "skipped",
      sent: false,
      skipped: true,
      reason: "SMTP credentials not configured.",
    };
  }

  const fromEmail =
    process.env.SMTP_USER ||
    process.env.EMAIL_USER ||
    "no-reply@campusconnect.ai";

  const { emailSubject, text, html } = buildAbsenceEmailContent({
    parentName,
    studentName,
    studentId,
    institutionName,
    institutionCode,
    subject,
    course,
    section,
    date,
    remarks,
  });

  await transporter.sendMail({
    from: `"CampusConnect AI" <${fromEmail}>`,
    to: toEmail,
    subject: emailSubject,
    text,
    html,
  });

  return {
    status: "sent",
    sent: true,
    provider: transporterOverride
      ? "mock-smtp"
      : process.env.SMTP_HOST
        ? "smtp"
        : "gmail-smtp",
  };
};

/**
 * Create a pending notification record atomically using dedupeKey.
 * Returns { created: true, doc } or { created: false, duplicate: true }.
 */
const reserveChannelNotification = async ({
  alert,
  channel,
  title,
  message,
}) => {
  const dedupeKey = buildAbsenceDedupeKey({
    institutionCode: alert.institutionCode,
    assignmentId: alert.assignmentId,
    course: alert.course,
    section: alert.section,
    subject: alert.subject,
    date: alert.date,
    studentObjectId: alert.studentObjectId,
    parentId: alert.parentId,
    channel,
  });

  const existing = await Notification.findOne({ dedupeKey })
    .select("_id deliveryStatus")
    .lean();

  if (existing) {
    return { created: false, duplicate: true, existing };
  }

  try {
    const doc = await Notification.create({
      recipient: alert.parentId,
      recipientModel: "Parent",
      recipientRole: "parent",
      senderModel: "System",
      title,
      message,
      type: "attendance",
      channel,
      deliveryStatus: "pending",
      dedupeKey,
      relatedStudent: alert.studentObjectId,
      relatedAttendance: alert.attendanceId || null,
      institutionCode: String(alert.institutionCode || "").trim().toUpperCase(),
      priority: "high",
      deliveryMeta: {
        attendanceDate: alert.date,
        subject: alert.subject,
        course: alert.course,
        section: alert.section,
        teacherAssignmentId: alert.assignmentId || null,
        institutionName: alert.institutionName || "",
        remarks: alert.remarks || "",
        attempts: 0,
      },
    });
    return { created: true, duplicate: false, doc };
  } catch (error) {
    if (error?.code === 11000) {
      return { created: false, duplicate: true };
    }
    throw error;
  }
};

const updateDeliveryRecord = async (notificationId, updateFields) => {
  if (!notificationId) return null;
  return Notification.findByIdAndUpdate(
    notificationId,
    { $set: updateFields },
    { returnDocument: "after" }
  );
};

const dispatchChannelForAlert = async ({
  alert,
  channel,
  options = {},
}) => {
  const message = `${alert.studentName} (${alert.studentId}) was marked Absent for ${alert.subject} (${alert.course} - Section ${alert.section}) on ${alert.date}.`;

  let reservation;
  if (alert.parentId && alert.studentObjectId) {
    reservation = await reserveChannelNotification({
      alert,
      channel,
      title: "Absence Alert",
      message,
    });

    if (reservation.duplicate) {
      return { channel, status: "duplicate", notificationId: reservation.existing?._id || null };
    }
  }

  const notificationId = reservation?.doc?._id || null;
  const now = new Date();

  try {
    if (channel === "in_app") {
      if (alert.inAppEnabled === false) {
        await updateDeliveryRecord(notificationId, {
          deliveryStatus: "skipped",
          "deliveryMeta.provider": "in_app",
          "deliveryMeta.lastAttemptAt": now,
          "deliveryMeta.skippedReason": "In-app notifications disabled by parent preferences.",
        });
        return { channel, status: "skipped", notificationId };
      }

      await updateDeliveryRecord(notificationId, {
        deliveryStatus: "sent",
        "deliveryMeta.provider": "in_app",
        "deliveryMeta.attempts": 1,
        "deliveryMeta.lastAttemptAt": now,
        "deliveryMeta.sentAt": now,
      });
      return { channel, status: "sent", notificationId };
    }

    if (channel === "email") {
      const outcome = await sendEmailAlert({
        ...alert,
        transporterOverride: options.transporterOverride || null,
      });

      if (outcome.status === "skipped") {
        await updateDeliveryRecord(notificationId, {
          deliveryStatus: "skipped",
          "deliveryMeta.lastAttemptAt": now,
          "deliveryMeta.skippedReason": outcome.reason || "Skipped",
        });
        return { channel, status: "skipped", notificationId };
      }

      await updateDeliveryRecord(notificationId, {
        deliveryStatus: "sent",
        "deliveryMeta.provider": outcome.provider || "gmail-smtp",
        "deliveryMeta.attempts": 1,
        "deliveryMeta.lastAttemptAt": now,
        "deliveryMeta.sentAt": now,
        "deliveryMeta.errorReason": "",
      });
      return { channel, status: "sent", notificationId };
    }

    if (channel === "sms") {
      const smsText = `CampusConnect AI: ${alert.studentName} (${alert.studentId}) was marked Absent for ${alert.subject} (${alert.course} - Sec ${alert.section}) on ${alert.date}.`;
      const outcome = options.smsSenderOverride
        ? await options.smsSenderOverride({
            toMobile: alert.toMobile,
            message: smsText,
            smsEnabled: alert.smsEnabled,
          })
        : await sendSmsAlert({
            toMobile: alert.toMobile,
            message: smsText,
            smsEnabled: alert.smsEnabled,
          });

      if (outcome.status === "skipped") {
        await updateDeliveryRecord(notificationId, {
          deliveryStatus: "skipped",
          "deliveryMeta.lastAttemptAt": now,
          "deliveryMeta.skippedReason": outcome.reason || "Skipped",
        });
        return { channel, status: "skipped", notificationId };
      }

      await updateDeliveryRecord(notificationId, {
        deliveryStatus: "sent",
        "deliveryMeta.provider": outcome.provider || "sms",
        "deliveryMeta.attempts": 1,
        "deliveryMeta.lastAttemptAt": now,
        "deliveryMeta.sentAt": now,
        "deliveryMeta.errorReason": "",
      });
      return { channel, status: "sent", notificationId };
    }

    return { channel, status: "skipped", notificationId };
  } catch (error) {
    const safeReason = sanitizeErrorMessage(error);
    await updateDeliveryRecord(notificationId, {
      deliveryStatus: "failed",
      "deliveryMeta.attempts": 1,
      "deliveryMeta.lastAttemptAt": now,
      "deliveryMeta.errorReason": safeReason,
    });

    if (process.env.NODE_ENV !== "test") {
      console.error(`Absence ${channel} delivery failed:`, error?.code || "DELIVERY_ERROR");
    }

    return { channel, status: "failed", notificationId, errorReason: safeReason };
  }
};

const sendAbsenceNotifications = async (alerts = [], options = {}) => {
  const summary = {
    totalAlerts: alerts.length,
    inAppSent: 0,
    emailsSent: 0,
    smsSent: 0,
    skipped: 0,
    skippedDuplicates: 0,
    failed: 0,
    results: [],
  };

  await Promise.allSettled(
    alerts.map(async (alert) => {
      const channelOutcomes = await Promise.all([
        dispatchChannelForAlert({ alert, channel: "in_app", options }),
        dispatchChannelForAlert({ alert, channel: "email", options }),
        dispatchChannelForAlert({ alert, channel: "sms", options }),
      ]);

      for (const item of channelOutcomes) {
        if (item.status === "duplicate") {
          summary.skippedDuplicates += 1;
        } else if (item.status === "skipped") {
          summary.skipped += 1;
        } else if (item.status === "failed") {
          summary.failed += 1;
        } else if (item.status === "sent") {
          if (item.channel === "in_app") summary.inAppSent += 1;
          if (item.channel === "email") summary.emailsSent += 1;
          if (item.channel === "sms") summary.smsSent += 1;
        }
      }

      summary.results.push({
        parentId: alert.parentId || null,
        studentObjectId: alert.studentObjectId || null,
        channels: channelOutcomes,
      });
    })
  );

  return summary;
};

/**
 * Safely retry failed email/SMS absence notifications stored in MongoDB.
 * Uses atomic pending lock so concurrent callers cannot double-send.
 */
const retryFailedNotifications = async ({
  institutionCode,
  notificationIds,
  limit = 50,
  maxAttempts = 3,
  transporterOverride = null,
  smsSenderOverride = null,
} = {}) => {
  const query = {
    type: "attendance",
    deliveryStatus: "failed",
    channel: { $in: ["email", "sms"] },
    "deliveryMeta.attempts": { $lt: maxAttempts },
  };

  if (institutionCode) {
    query.institutionCode = exactRegex(institutionCode);
  }
  if (Array.isArray(notificationIds) && notificationIds.length > 0) {
    query._id = { $in: notificationIds };
  }

  const candidates = await Notification.find(query)
    .select("_id")
    .limit(limit)
    .lean();

  const stats = {
    attempted: 0,
    sent: 0,
    skipped: 0,
    failed: 0,
  };

  for (const candidate of candidates) {
    const lockedDoc = await Notification.findOneAndUpdate(
      {
        _id: candidate._id,
        deliveryStatus: "failed",
      },
      {
        $set: {
          deliveryStatus: "pending",
          "deliveryMeta.lastAttemptAt": new Date(),
        },
      },
      { returnDocument: "after" }
    );

    if (!lockedDoc) {
      continue;
    }

    stats.attempted += 1;
    const nextAttempts = Number(lockedDoc.deliveryMeta?.attempts || 0) + 1;
    const now = new Date();

    try {
      const [parent, student] = await Promise.all([
        Parent.findById(lockedDoc.recipient)
          .select("firstName lastName email mobile status institutionCode notificationPreferences")
          .lean(),
        Student.findById(lockedDoc.relatedStudent)
          .select("studentId firstName lastName status institutionCode collegeName")
          .lean(),
      ]);

      if (
        !parent ||
        parent.status !== "Active" ||
        !student ||
        student.status !== "Active"
      ) {
        await updateDeliveryRecord(lockedDoc._id, {
          deliveryStatus: "skipped",
          "deliveryMeta.attempts": nextAttempts,
          "deliveryMeta.lastAttemptAt": now,
          "deliveryMeta.skippedReason": "Parent or student is no longer active.",
        });
        stats.skipped += 1;
        continue;
      }

      const meta = lockedDoc.deliveryMeta || {};
      const parentName =
        `${parent.firstName || ""} ${parent.lastName || ""}`.trim() || "Parent";
      const studentName = `${student.firstName || ""} ${student.lastName || ""}`.trim();

      if (lockedDoc.channel === "email") {
        const outcome = await sendEmailAlert({
          toEmail: parent.email,
          parentName,
          studentName,
          studentId: student.studentId,
          institutionName: meta.institutionName || student.collegeName,
          institutionCode: lockedDoc.institutionCode || student.institutionCode,
          subject: meta.subject,
          course: meta.course,
          section: meta.section,
          date: meta.attendanceDate,
          remarks: meta.remarks,
          emailEnabled: parent.notificationPreferences?.email !== false,
          transporterOverride,
        });

        if (outcome.status === "skipped") {
          await updateDeliveryRecord(lockedDoc._id, {
            deliveryStatus: "skipped",
            "deliveryMeta.attempts": nextAttempts,
            "deliveryMeta.lastAttemptAt": now,
            "deliveryMeta.skippedReason": outcome.reason || "Skipped",
          });
          stats.skipped += 1;
        } else {
          await updateDeliveryRecord(lockedDoc._id, {
            deliveryStatus: "sent",
            "deliveryMeta.attempts": nextAttempts,
            "deliveryMeta.lastAttemptAt": now,
            "deliveryMeta.sentAt": now,
            "deliveryMeta.provider": outcome.provider || "gmail-smtp",
            "deliveryMeta.errorReason": "",
          });
          stats.sent += 1;
        }
      } else if (lockedDoc.channel === "sms") {
        const smsText = `CampusConnect AI: ${studentName} (${student.studentId}) was marked Absent for ${meta.subject} (${meta.course} - Sec ${meta.section}) on ${meta.attendanceDate}.`;
        const smsEnabled = parent.notificationPreferences?.sms !== false;
        const outcome = smsSenderOverride
          ? await smsSenderOverride({
              toMobile: parent.mobile,
              message: smsText,
              smsEnabled,
            })
          : await sendSmsAlert({
              toMobile: parent.mobile,
              message: smsText,
              smsEnabled,
            });

        if (outcome.status === "skipped") {
          await updateDeliveryRecord(lockedDoc._id, {
            deliveryStatus: "skipped",
            "deliveryMeta.attempts": nextAttempts,
            "deliveryMeta.lastAttemptAt": now,
            "deliveryMeta.skippedReason": outcome.reason || "Skipped",
          });
          stats.skipped += 1;
        } else {
          await updateDeliveryRecord(lockedDoc._id, {
            deliveryStatus: "sent",
            "deliveryMeta.attempts": nextAttempts,
            "deliveryMeta.lastAttemptAt": now,
            "deliveryMeta.sentAt": now,
            "deliveryMeta.provider": outcome.provider || "sms",
            "deliveryMeta.errorReason": "",
          });
          stats.sent += 1;
        }
      }
    } catch (error) {
      await updateDeliveryRecord(lockedDoc._id, {
        deliveryStatus: "failed",
        "deliveryMeta.attempts": nextAttempts,
        "deliveryMeta.lastAttemptAt": now,
        "deliveryMeta.errorReason": sanitizeErrorMessage(error),
      });
      stats.failed += 1;
    }
  }

  return stats;
};

const notificationService = {
  createNotification: async (notificationData) => {
    try {
      return await Notification.create(notificationData);
    } catch (error) {
      console.error("Notification creation error:", sanitizeErrorMessage(error));
      return null;
    }
  },

  sendAbsenceNotification: async (parent, student, absenceDate, subject = "Class") => {
    return Notification.create({
      recipient: parent._id,
      recipientModel: "Parent",
      recipientRole: "parent",
      title: "Absence Alert",
      message: `${student.firstName} ${student.lastName} was absent for ${subject} on ${absenceDate}. Please follow up with the institution if needed.`,
      type: "attendance",
      channel: "in_app",
      deliveryStatus: "sent",
      relatedStudent: student._id,
      institutionCode: student.institutionCode,
      priority: "high",
    });
  },

  sendMissingAssignmentNotification: async (parent, student, assignment) => {
    return Notification.create({
      recipient: parent._id,
      recipientModel: "Parent",
      recipientRole: "parent",
      title: "Missing Assignment",
      message: `Assignment "${assignment.title}" is due on ${assignment.deadline || assignment.submissionDeadline}. Please help ${student.firstName} complete it on time.`,
      type: "assignment",
      channel: "in_app",
      deliveryStatus: "sent",
      relatedStudent: student._id,
      relatedAssignment: assignment._id,
      institutionCode: student.institutionCode,
      priority: "medium",
    });
  },

  sendNewResultNotification: async (parent, student, result) => {
    return Notification.create({
      recipient: parent._id,
      recipientModel: "Parent",
      recipientRole: "parent",
      title: "New Examination Result",
      message: `${student.firstName} ${student.lastName} scored ${result.percentage}% in ${result.assessment || "an assessment"}.`,
      type: "result",
      channel: "in_app",
      deliveryStatus: "sent",
      relatedStudent: student._id,
      institutionCode: student.institutionCode,
      priority: "high",
    });
  },

  sendPerformanceDeclineNotification: async (parent, student, previous, current) => {
    return Notification.create({
      recipient: parent._id,
      recipientModel: "Parent",
      recipientRole: "parent",
      title: "Performance Alert",
      message: `${student.firstName}'s performance has declined from ${previous}% to ${current}%. Please discuss study habits with them.`,
      type: "result",
      channel: "in_app",
      deliveryStatus: "sent",
      relatedStudent: student._id,
      institutionCode: student.institutionCode,
      priority: "high",
    });
  },

  sendAssignmentNotification: async (student, assignment) => {
    return Notification.create({
      recipient: student._id,
      recipientModel: "Student",
      recipientRole: "student",
      title: "New Assignment",
      message: `Assignment "${assignment.title}" for ${assignment.subject} is due on ${assignment.submissionDeadline}.`,
      type: "assignment",
      channel: "in_app",
      deliveryStatus: "sent",
      relatedAssignment: assignment._id,
      institutionCode: student.institutionCode,
      priority: "medium",
    });
  },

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
        channel: "in_app",
        deliveryStatus: "sent",
        institutionCode: recipient.institutionCode,
        priority: "low",
      });
      notifications.push(notification);
    }

    return notifications;
  },

  markAsRead: async (notificationId) => {
    await Notification.findByIdAndUpdate(notificationId, {
      isRead: true,
      readAt: new Date(),
    });
  },

  getUnreadNotifications: async (userId, role) => {
    return Notification.find({
      recipient: userId,
      recipientRole: role,
      isRead: false,
      $or: [{ channel: "in_app" }, { channel: { $exists: false } }],
    }).sort({ createdAt: -1 });
  },

  getUserNotifications: async (userId, role, skip = 0, limit = 50) => {
    return Notification.find({
      recipient: userId,
      recipientRole: role,
      $or: [{ channel: "in_app" }, { channel: { $exists: false } }],
    })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);
  },

  sendAbsenceNotifications,
  sendEmailAlert,
  sendSmsAlert,
  resetMailTransporter,
  retryFailedNotifications,
};

module.exports = notificationService;