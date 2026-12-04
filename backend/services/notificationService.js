/**
 * Unified Notification Service (Single Source of Truth)
 *
 * Manages in-app notifications, SMTP email alerts (Nodemailer),
 * SMS alerts (Textbee primary free gateway + Plivo / Fast2SMS / Twilio support),
 * MongoDB delivery tracking, duplicate prevention, delivery status sync,
 * and safe retries.
 */

const nodemailer = require("nodemailer");
const Notification = require("../models/Notification");
const Parent = require("../models/Parent");
const Student = require("../models/Student");

const DEFAULT_TIMEOUT_MS = Number(process.env.NOTIFICATION_TIMEOUT_MS || 10000);
const DEFAULT_SOCKET_TIMEOUT_MS = Number(
  process.env.NOTIFICATION_SOCKET_TIMEOUT_MS || 15000
);

const STUDY_MATERIAL_TYPE_LABELS = {
  "Lecture Notes": "lecture notes",
  "Lab Manuals": "lab manuals",
  Syllabus: "syllabus",
  "Previous Question Papers": "previous question papers",
  "Reference Books": "reference books",
  Presentations: "presentations",
  "Reference Links": "reference links",
  "Other Resources": "study resources",
};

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

// Strip emails, phone numbers, auth headers, and API keys before logging or storing errors.
const sanitizeErrorMessage = (error) => {
  const raw =
    typeof error === "string"
      ? error
      : Array.isArray(error?.message)
        ? error.message.join("; ")
        : error?.message || error?.code || "Notification delivery error";

  return String(raw)
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[REDACTED_EMAIL]")
    .replace(/\+?\d[\d\s-]{7,}\d/g, "[REDACTED_PHONE]")
    .replace(/(Basic|Bearer)\s+[A-Za-z0-9+/=._-]+/gi, "$1 [REDACTED_TOKEN]")
    .replace(
      /(api[_-]?key|auth[_-]?token|password|secret)=[^&\s]+/gi,
      "$1=[REDACTED]"
    )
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

/**
 * Validate and normalize Indian mobile numbers.
 * Accepts 10 digits, 0-prefixed 11 digits, 91-prefixed 12 digits, or +91 E.164
 * (with optional spaces/hyphens). Indian mobile numbers must start with 6, 7, 8, or 9.
 */
const normalizeIndianMobile = (mobile) => {
  const raw = String(mobile ?? "").trim();
  if (!raw) {
    return {
      valid: false,
      national10: "",
      e164: "",
      reason: "Parent mobile number is missing.",
    };
  }

  if (!/^\+?[\d\s()-]+$/.test(raw)) {
    return {
      valid: false,
      national10: "",
      e164: "",
      reason: "Invalid parent mobile number format.",
    };
  }

  const hasPlus = raw.startsWith("+");
  const digits = raw.replace(/\D/g, "");
  let national10 = "";

  if (hasPlus) {
    if (digits.startsWith("91") && digits.length === 12) {
      national10 = digits.slice(2);
    }
  } else if (digits.length === 10) {
    national10 = digits;
  } else if (digits.length === 11 && digits.startsWith("0")) {
    national10 = digits.slice(1);
  } else if (digits.length === 12 && digits.startsWith("91")) {
    national10 = digits.slice(2);
  }

  if (!/^[6-9]\d{9}$/.test(national10)) {
    return {
      valid: false,
      national10: "",
      e164: "",
      reason: "Invalid Indian mobile number.",
    };
  }

  return {
    valid: true,
    national10,
    e164: `+91${national10}`,
    reason: "",
  };
};

const formatIndianE164 = (mobile) => {
  const parsed = normalizeIndianMobile(mobile);
  return parsed.valid ? parsed.e164 : "";
};

const buildAbsenceSmsText = ({ studentName, subject, date }) =>
  `Dear Parent, your child ${studentName || "Student"} was marked absent for ${subject || "Class"} on ${date || "today"}. Please check the CampusConnect AI Parent Portal for details.`;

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

const resolveSmsProvider = () => {
  const explicit = String(process.env.SMS_PROVIDER || "").trim().toLowerCase();
  if (explicit && ["textbee", "plivo", "fast2sms", "twilio"].includes(explicit)) {
    return explicit;
  }
  if (process.env.TEXTBEE_API_KEY) {
    return "textbee";
  }
  if (process.env.PLIVO_AUTH_ID && process.env.PLIVO_AUTH_TOKEN) {
    return "plivo";
  }
  if (process.env.FAST2SMS_API_KEY) {
    return "fast2sms";
  }
  if (
    process.env.TWILIO_ACCOUNT_SID &&
    process.env.TWILIO_AUTH_TOKEN &&
    process.env.TWILIO_PHONE_NUMBER
  ) {
    return "twilio";
  }
  return "";
};

const sendViaTextbee = async ({ e164Mobile, message }) => {
  const apiKey = process.env.TEXTBEE_API_KEY;
  const deviceId = process.env.TEXTBEE_DEVICE_ID;
  const baseUrl =
    process.env.TEXTBEE_BASE_URL || "https://api.textbee.dev/api/v1";

  if (!apiKey) {
    return {
      status: "skipped",
      accepted: false,
      sent: false,
      skipped: true,
      reason: "Textbee API key not configured.",
    };
  }

  const payload = {
    recipients: [e164Mobile],
    message,
  };

  if (deviceId) {
    payload.deviceId = deviceId;
  }

  const response = await fetchWithTimeout(`${baseUrl}/gateway/send-sms`, {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const json = await response.json().catch(() => ({}));
  const data = json?.data || json;

  if (!response.ok || data?.success === false) {
    throw new Error(
      data?.message || json?.error || `Textbee HTTP ${response.status}`
    );
  }

  const smsBatchId = String(data?.smsBatchId || "");
  if (!smsBatchId) {
    throw new Error("Textbee accepted request without returning smsBatchId.");
  }

  return {
    status: "accepted",
    accepted: true,
    sent: false,
    delivered: false,
    provider: "Textbee",
    providerMessageId: smsBatchId,
    providerStatus: "queued",
  };
};

const sendViaPlivo = async ({ e164Mobile, message }) => {
  const authId = process.env.PLIVO_AUTH_ID;
  const authToken = process.env.PLIVO_AUTH_TOKEN;
  const powerpackUuid = process.env.PLIVO_POWERPACK_UUID;
  const senderId = process.env.PLIVO_SENDER_ID || "CampusAI";
  const callbackUrl =
    process.env.PLIVO_STATUS_CALLBACK_URL || process.env.SMS_STATUS_CALLBACK_URL;

  if (!authId || !authToken) {
    return {
      status: "skipped",
      accepted: false,
      sent: false,
      skipped: true,
      reason: "Plivo SMS credentials not configured.",
    };
  }

  const authHeader = Buffer.from(`${authId}:${authToken}`).toString("base64");
  const payload = {
    dst: e164Mobile,
    text: message,
  };

  if (powerpackUuid) {
    payload.powerpack_uuid = powerpackUuid;
  } else {
    payload.src = senderId;
  }

  if (callbackUrl) {
    payload.url = callbackUrl;
    payload.method = "POST";
  }

  const response = await fetchWithTimeout(
    `https://api.plivo.com/v1/Account/${encodeURIComponent(authId)}/Message/`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${authHeader}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    }
  );

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || data.message || `Plivo HTTP ${response.status}`);
  }

  const messageUuid = Array.isArray(data.message_uuid)
    ? String(data.message_uuid[0] || "")
    : String(data.message_uuid || "");

  if (!messageUuid) {
    throw new Error("Plivo accepted request without returning message_uuid.");
  }

  return {
    status: "accepted",
    accepted: true,
    sent: false,
    delivered: false,
    provider: "Plivo",
    providerMessageId: messageUuid,
    providerStatus: "queued",
  };
};

const sendViaFast2Sms = async ({
  national10,
  message,
  studentName,
  subject,
  date,
}) => {
  const apiKey = process.env.FAST2SMS_API_KEY;
  if (!apiKey) {
    return {
      status: "skipped",
      accepted: false,
      sent: false,
      skipped: true,
      reason: "Fast2SMS API key not configured.",
    };
  }

  const route = process.env.FAST2SMS_ROUTE || "q";
  const body =
    route === "dlt" &&
    process.env.FAST2SMS_DLT_TEMPLATE_ID &&
    process.env.FAST2SMS_SENDER_ID
      ? {
          route: "dlt",
          sender_id: process.env.FAST2SMS_SENDER_ID,
          message: process.env.FAST2SMS_DLT_TEMPLATE_ID,
          variables_values: `${studentName || "Student"}|${subject || "Class"}|${date || ""}`,
          flash: 0,
          numbers: national10,
        }
      : {
          route: "q",
          message,
          language: "english",
          flash: 0,
          numbers: national10,
        };

  const response = await fetchWithTimeout("https://www.fast2sms.com/dev/bulkV2", {
    method: "POST",
    headers: {
      authorization: apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.return === false) {
    const errText = Array.isArray(data.message)
      ? data.message.join("; ")
      : data.message || `Fast2SMS HTTP ${response.status}`;
    throw new Error(errText);
  }

  return {
    status: "accepted",
    accepted: true,
    sent: false,
    delivered: false,
    provider: "Fast2SMS",
    providerMessageId: String(data.request_id || ""),
    providerStatus: "queued",
  };
};

const sendViaTwilio = async ({ e164Mobile, message }) => {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const fromNumber = process.env.TWILIO_PHONE_NUMBER;
  const contentSid = process.env.TWILIO_CONTENT_SID;
  const callbackUrl =
    process.env.TWILIO_STATUS_CALLBACK_URL || process.env.SMS_STATUS_CALLBACK_URL;

  if (!sid || !token || !fromNumber) {
    return {
      status: "skipped",
      accepted: false,
      sent: false,
      skipped: true,
      reason: "Twilio SMS credentials not configured.",
    };
  }

  const authHeader = Buffer.from(`${sid}:${token}`).toString("base64");
  const params = new URLSearchParams({
    To: e164Mobile,
    From: fromNumber,
  });

  if (contentSid) {
    params.append("ContentSid", contentSid);
  } else {
    params.append("Body", message);
  }

  if (callbackUrl) {
    params.append("StatusCallback", callbackUrl);
  }

  const response = await fetchWithTimeout(
    `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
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
    throw new Error(data.message || `Twilio HTTP ${response.status}`);
  }

  return {
    status: "accepted",
    accepted: true,
    sent: false,
    delivered: false,
    provider: "Twilio",
    providerMessageId: String(data.sid || ""),
    providerStatus: String(data.status || "queued"),
  };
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

const sendSmsAlert = async ({
  toMobile,
  message,
  smsEnabled = true,
  studentName = "",
  subject = "",
  date = "",
}) => {
  if (smsEnabled === false || process.env.SMS_ENABLED === "false") {
    return {
      status: "skipped",
      accepted: false,
      sent: false,
      skipped: true,
      reason: "SMS notifications disabled.",
    };
  }

  const parsedMobile = normalizeIndianMobile(toMobile);
  if (!parsedMobile.valid) {
    return {
      status: "skipped",
      accepted: false,
      sent: false,
      skipped: true,
      reason: parsedMobile.reason,
    };
  }

  const provider = resolveSmsProvider();

  if (provider === "textbee") {
    return sendViaTextbee({
      e164Mobile: parsedMobile.e164,
      message,
    });
  }

  if (provider === "plivo") {
    return sendViaPlivo({
      e164Mobile: parsedMobile.e164,
      message,
    });
  }

  if (provider === "fast2sms") {
    return sendViaFast2Sms({
      national10: parsedMobile.national10,
      message,
      studentName,
      subject,
      date,
    });
  }

  if (provider === "twilio") {
    return sendViaTwilio({
      e164Mobile: parsedMobile.e164,
      message,
    });
  }

  if (process.env.SMS_ENABLED === "true" && process.env.NODE_ENV === "test") {
    return {
      status: "accepted",
      accepted: true,
      sent: false,
      simulated: true,
      provider: "mock-sms",
      providerMessageId: `mock-${Date.now()}`,
      providerStatus: "queued",
    };
  }

  return {
    status: "skipped",
    accepted: false,
    sent: false,
    skipped: true,
    reason: "SMS provider credentials not configured.",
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

const mapProviderStateToDeliveryStatus = (providerState) => {
  const state = String(providerState || "").trim().toLowerCase();
  if (state === "delivered") return "delivered";
  if (state === "sent") return "sent";
  if (["queued", "accepted", "sending", "pending", "dispatched"].includes(state)) {
    return "accepted";
  }
  if (["failed", "undelivered", "rejected"].includes(state)) return "failed";
  return "";
};

const fetchProviderMessageStatus = async ({ provider, providerMessageId }) => {
  if (!providerMessageId) {
    return null;
  }

  if (provider === "Textbee") {
    const apiKey = process.env.TEXTBEE_API_KEY;
    const baseUrl =
      process.env.TEXTBEE_BASE_URL || "https://api.textbee.dev/api/v1";
    if (!apiKey) return null;

    const response = await fetchWithTimeout(
      `${baseUrl}/gateway/messages?smsBatchId=${encodeURIComponent(providerMessageId)}`,
      {
        method: "GET",
        headers: {
          "x-api-key": apiKey,
        },
      }
    );

    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(
        json?.message || json?.error || `Textbee status HTTP ${response.status}`
      );
    }

    const list = Array.isArray(json?.data?.messages)
      ? json.data.messages
      : Array.isArray(json?.messages)
        ? json.messages
        : Array.isArray(json?.data)
          ? json.data
          : [];

    if (list.length === 0) {
      return {
        providerState: "pending",
        errorCode: "",
      };
    }

    const item = list[0];
    return {
      providerState: String(item.status || "pending").toLowerCase(),
      errorCode: item.errorCode ? String(item.errorCode) : "",
    };
  }

  if (provider === "Plivo") {
    const authId = process.env.PLIVO_AUTH_ID;
    const authToken = process.env.PLIVO_AUTH_TOKEN;
    if (!authId || !authToken) return null;

    const authHeader = Buffer.from(`${authId}:${authToken}`).toString("base64");
    const response = await fetchWithTimeout(
      `https://api.plivo.com/v1/Account/${encodeURIComponent(authId)}/Message/${encodeURIComponent(providerMessageId)}/`,
      {
        method: "GET",
        headers: {
          Authorization: `Basic ${authHeader}`,
        },
      }
    );

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || data.message || `Plivo status HTTP ${response.status}`);
    }

    return {
      providerState: String(data.message_state || "queued").toLowerCase(),
      errorCode:
        data.error_code && data.error_code !== "000" ? String(data.error_code) : "",
    };
  }

  if (provider === "Twilio") {
    const sid = process.env.TWILIO_ACCOUNT_SID;
    const token = process.env.TWILIO_AUTH_TOKEN;
    if (!sid || !token) return null;

    const authHeader = Buffer.from(`${sid}:${token}`).toString("base64");
    const response = await fetchWithTimeout(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages/${encodeURIComponent(providerMessageId)}.json`,
      {
        method: "GET",
        headers: {
          Authorization: `Basic ${authHeader}`,
        },
      }
    );

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || `Twilio status HTTP ${response.status}`);
    }

    return {
      providerState: String(data.status || "queued").toLowerCase(),
      errorCode: data.error_code ? String(data.error_code) : "",
    };
  }

  return null;
};

const dispatchChannelForAlert = async ({
  alert,
  channel,
  options = {},
}) => {
  const message =
    channel === "sms"
      ? buildAbsenceSmsText({
          studentName: alert.studentName,
          subject: alert.subject,
          date: alert.date,
        })
      : `${alert.studentName} (${alert.studentId}) was marked Absent for ${alert.subject} (${alert.course} - Section ${alert.section}) on ${alert.date}.`;

  let reservation;
  if (alert.parentId && alert.studentObjectId) {
    reservation = await reserveChannelNotification({
      alert,
      channel,
      title: "Absence Alert",
      message,
    });

    if (reservation.duplicate) {
      return {
        channel,
        status: "duplicate",
        notificationId: reservation.existing?._id || null,
      };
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
          "deliveryMeta.skippedReason":
            "In-app notifications disabled by parent preferences.",
        });
        return { channel, status: "skipped", notificationId };
      }

      await updateDeliveryRecord(notificationId, {
        deliveryStatus: "sent",
        "deliveryMeta.provider": "in_app",
        "deliveryMeta.attempts": 1,
        "deliveryMeta.lastAttemptAt": now,
        "deliveryMeta.sentAt": now,
        "deliveryMeta.deliveredAt": now,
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
      const outcome = options.smsSenderOverride
        ? await options.smsSenderOverride({
            toMobile: alert.toMobile,
            message,
            smsEnabled: alert.smsEnabled,
            studentName: alert.studentName,
            subject: alert.subject,
            date: alert.date,
          })
        : await sendSmsAlert({
            toMobile: alert.toMobile,
            message,
            smsEnabled: alert.smsEnabled,
            studentName: alert.studentName,
            subject: alert.subject,
            date: alert.date,
          });

      if (outcome.status === "skipped") {
        await updateDeliveryRecord(notificationId, {
          deliveryStatus: "skipped",
          "deliveryMeta.lastAttemptAt": now,
          "deliveryMeta.skippedReason": outcome.reason || "Skipped",
        });
        return {
          channel,
          status: "skipped",
          notificationId,
          reason: outcome.reason || "Skipped",
        };
      }

      const finalStatus =
        outcome.status === "delivered"
          ? "delivered"
          : outcome.status === "sent"
            ? "sent"
            : "accepted";

      await updateDeliveryRecord(notificationId, {
        deliveryStatus: finalStatus,
        "deliveryMeta.provider": outcome.provider || "sms",
        "deliveryMeta.providerMessageId": outcome.providerMessageId || "",
        "deliveryMeta.providerStatus": outcome.providerStatus || "queued",
        "deliveryMeta.attempts": 1,
        "deliveryMeta.lastAttemptAt": now,
        "deliveryMeta.acceptedAt": now,
        ...(finalStatus === "sent" || finalStatus === "delivered"
          ? { "deliveryMeta.sentAt": now }
          : {}),
        ...(finalStatus === "delivered"
          ? { "deliveryMeta.deliveredAt": now }
          : {}),
        "deliveryMeta.errorReason": "",
      });

      return {
        channel,
        status: finalStatus,
        notificationId,
        provider: outcome.provider || "sms",
        providerMessageId: outcome.providerMessageId || "",
        providerStatus: outcome.providerStatus || "queued",
      };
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
      console.error(
        `Absence ${channel} delivery failed:`,
        error?.code || "DELIVERY_ERROR"
      );
    }

    return { channel, status: "failed", notificationId, errorReason: safeReason };
  }
};

const sendAbsenceNotifications = async (alerts = [], options = {}) => {
  const summary = {
    totalAlerts: alerts.length,
    inAppSent: 0,
    emailsSent: 0,
    smsAccepted: 0,
    smsDelivered: 0,
    smsSent: 0,
    skipped: 0,
    skippedDuplicates: 0,
    failed: 0,
    results: [],
  };

  const batchSize = 5;
  for (let i = 0; i < alerts.length; i += batchSize) {
    const batch = alerts.slice(i, i + batchSize);
    await Promise.allSettled(
      batch.map(async (alert) => {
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
          } else if (item.status === "accepted") {
            if (item.channel === "sms") summary.smsAccepted += 1;
          } else if (item.status === "delivered") {
            if (item.channel === "sms") {
              summary.smsDelivered += 1;
              summary.smsSent += 1;
            }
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
  }

  return summary;
};

/**
 * Poll Textbee/Plivo/Twilio for actual delivery status on SMS notifications
 * that were accepted by the provider (`deliveryStatus: "accepted"` or `"sent"`).
 */
const syncSmsDeliveryStatus = async ({
  institutionCode,
  notificationIds,
  limit = 50,
} = {}) => {
  const query = {
    type: "attendance",
    channel: "sms",
    deliveryStatus: { $in: ["accepted", "sent"] },
    "deliveryMeta.providerMessageId": { $exists: true, $ne: "" },
  };

  if (institutionCode) {
    query.institutionCode = exactRegex(institutionCode);
  }
  if (Array.isArray(notificationIds) && notificationIds.length > 0) {
    query._id = { $in: notificationIds };
  }

  const docs = await Notification.find(query)
    .select("_id deliveryStatus deliveryMeta")
    .limit(limit)
    .lean();

  const stats = {
    checked: 0,
    delivered: 0,
    sent: 0,
    stillQueued: 0,
    failed: 0,
    unchanged: 0,
  };

  for (const doc of docs) {
    const provider = doc.deliveryMeta?.provider;
    const providerMessageId = doc.deliveryMeta?.providerMessageId;

    try {
      const statusInfo = await fetchProviderMessageStatus({
        provider,
        providerMessageId,
      });

      if (!statusInfo) {
        stats.unchanged += 1;
        continue;
      }

      stats.checked += 1;
      const mappedStatus = mapProviderStateToDeliveryStatus(statusInfo.providerState);
      const now = new Date();

      if (mappedStatus === "delivered") {
        await updateDeliveryRecord(doc._id, {
          deliveryStatus: "delivered",
          "deliveryMeta.providerStatus": statusInfo.providerState,
          "deliveryMeta.deliveredAt": now,
          "deliveryMeta.sentAt": doc.deliveryMeta?.sentAt || now,
          "deliveryMeta.providerErrorCode": "",
        });
        stats.delivered += 1;
      } else if (mappedStatus === "sent") {
        await updateDeliveryRecord(doc._id, {
          deliveryStatus: "sent",
          "deliveryMeta.providerStatus": statusInfo.providerState,
          "deliveryMeta.sentAt": doc.deliveryMeta?.sentAt || now,
        });
        stats.sent += 1;
      } else if (mappedStatus === "failed") {
        await updateDeliveryRecord(doc._id, {
          deliveryStatus: "failed",
          "deliveryMeta.providerStatus": statusInfo.providerState,
          "deliveryMeta.providerErrorCode": statusInfo.errorCode,
          "deliveryMeta.errorReason": statusInfo.errorCode
            ? `Carrier delivery failed (code ${statusInfo.errorCode}).`
            : `Carrier reported status: ${statusInfo.providerState}.`,
        });
        stats.failed += 1;
      } else {
        await updateDeliveryRecord(doc._id, {
          "deliveryMeta.providerStatus": statusInfo.providerState,
        });
        stats.stillQueued += 1;
      }
    } catch (error) {
      stats.unchanged += 1;
      if (process.env.NODE_ENV !== "test") {
        console.error("SMS status sync failed:", error?.code || "SYNC_ERROR");
      }
    }
  }

  return stats;
};

/**
 * Handle Textbee webhook events (`MESSAGE_SENT`, `MESSAGE_DELIVERED`, `MESSAGE_FAILED`).
 */
const processTextbeeStatusWebhook = async (payload = {}) => {
  const smsBatchId = String(payload.smsBatchId || "").trim();
  const rawEvent = String(payload.webhookEvent || payload.event || "").trim().toUpperCase();
  let providerState = String(payload.status || "").trim().toLowerCase();

  if (!providerState && rawEvent === "MESSAGE_SENT") providerState = "sent";
  if (!providerState && rawEvent === "MESSAGE_DELIVERED") providerState = "delivered";
  if (!providerState && rawEvent === "MESSAGE_FAILED") providerState = "failed";

  if (!smsBatchId || !providerState) {
    return { updated: false, reason: "Missing smsBatchId or status." };
  }

  const mappedStatus = mapProviderStateToDeliveryStatus(providerState);
  if (!mappedStatus) {
    return { updated: false, reason: "Unrecognized status value." };
  }

  const now = new Date();
  const updateFields = {
    deliveryStatus: mappedStatus,
    "deliveryMeta.providerStatus": providerState,
  };

  if (mappedStatus === "sent") {
    updateFields["deliveryMeta.sentAt"] = now;
  } else if (mappedStatus === "delivered") {
    updateFields["deliveryMeta.sentAt"] = now;
    updateFields["deliveryMeta.deliveredAt"] = now;
    updateFields["deliveryMeta.providerErrorCode"] = "";
    updateFields["deliveryMeta.errorReason"] = "";
  } else if (mappedStatus === "failed") {
    const errorCode = String(payload.errorCode || "").trim();
    updateFields["deliveryMeta.providerErrorCode"] = errorCode;
    updateFields["deliveryMeta.errorReason"] = sanitizeErrorMessage(
      payload.errorMessage || `Textbee reported status: ${providerState}`
    );
  }

  const updatedDoc = await Notification.findOneAndUpdate(
    {
      channel: "sms",
      "deliveryMeta.provider": "Textbee",
      "deliveryMeta.providerMessageId": smsBatchId,
    },
    { $set: updateFields },
    { returnDocument: "after" }
  ).select("_id deliveryStatus");

  if (!updatedDoc) {
    return { updated: false, reason: "Matching notification record not found." };
  }

  return {
    updated: true,
    notificationId: updatedDoc._id,
    deliveryStatus: updatedDoc.deliveryStatus,
  };
};

/**
 * Handle Plivo StatusCallback webhook updates (`MessageUUID`, `Status`, `ErrorCode`).
 */
const processPlivoStatusWebhook = async (payload = {}) => {
  const messageUuid = String(payload.MessageUUID || payload.message_uuid || "").trim();
  const providerState = String(payload.Status || payload.status || "").trim().toLowerCase();
  const errorCode = String(payload.ErrorCode || payload.error_code || "").trim();

  if (!messageUuid || !providerState) {
    return { updated: false, reason: "Missing MessageUUID or Status." };
  }

  const mappedStatus = mapProviderStateToDeliveryStatus(providerState);
  if (!mappedStatus) {
    return { updated: false, reason: "Unrecognized status value." };
  }

  const now = new Date();
  const updateFields = {
    deliveryStatus: mappedStatus,
    "deliveryMeta.providerStatus": providerState,
  };

  if (mappedStatus === "sent") {
    updateFields["deliveryMeta.sentAt"] = now;
  } else if (mappedStatus === "delivered") {
    updateFields["deliveryMeta.sentAt"] = now;
    updateFields["deliveryMeta.deliveredAt"] = now;
    updateFields["deliveryMeta.providerErrorCode"] = "";
    updateFields["deliveryMeta.errorReason"] = "";
  } else if (mappedStatus === "failed") {
    updateFields["deliveryMeta.providerErrorCode"] = errorCode;
    updateFields["deliveryMeta.errorReason"] = errorCode
      ? `Plivo delivery failed (code ${errorCode}).`
      : `Plivo reported status: ${providerState}.`;
  }

  const updatedDoc = await Notification.findOneAndUpdate(
    {
      channel: "sms",
      "deliveryMeta.provider": "Plivo",
      "deliveryMeta.providerMessageId": messageUuid,
    },
    { $set: updateFields },
    { returnDocument: "after" }
  ).select("_id deliveryStatus");

  if (!updatedDoc) {
    return { updated: false, reason: "Matching notification record not found." };
  }

  return {
    updated: true,
    notificationId: updatedDoc._id,
    deliveryStatus: updatedDoc.deliveryStatus,
  };
};

/**
 * Safely retry failed email/SMS absence notifications stored in MongoDB.
 * Uses atomic pending lock so concurrent callers cannot double-send.
 */
const retryFailedNotifications = async ({
  institutionCode,
  notificationIds,
  channels = ["email", "sms"],
  limit = 50,
  maxAttempts = 3,
  transporterOverride = null,
  smsSenderOverride = null,
} = {}) => {
  const query = {
    type: "attendance",
    deliveryStatus: "failed",
    channel: { $in: channels },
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
    accepted: 0,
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
          .select(
            "firstName lastName email mobile status institutionCode notificationPreferences"
          )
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
        if (meta.providerMessageId && meta.provider) {
          const existingRemote = await fetchProviderMessageStatus({
            provider: meta.provider,
            providerMessageId: meta.providerMessageId,
          }).catch(() => null);

          const mappedExisting = existingRemote
            ? mapProviderStateToDeliveryStatus(existingRemote.providerState)
            : "";

          if (["accepted", "sent", "delivered"].includes(mappedExisting)) {
            await updateDeliveryRecord(lockedDoc._id, {
              deliveryStatus: mappedExisting,
              "deliveryMeta.providerStatus": existingRemote.providerState,
              "deliveryMeta.errorReason": "",
              ...(mappedExisting === "delivered"
                ? { "deliveryMeta.deliveredAt": now }
                : {}),
            });
            if (mappedExisting === "accepted") stats.accepted += 1;
            else stats.sent += 1;
            continue;
          }
        }

        const smsText = buildAbsenceSmsText({
          studentName,
          subject: meta.subject,
          date: meta.attendanceDate,
        });
        const smsEnabled = parent.notificationPreferences?.sms !== false;
        const outcome = smsSenderOverride
          ? await smsSenderOverride({
              toMobile: parent.mobile,
              message: smsText,
              smsEnabled,
              studentName,
              subject: meta.subject,
              date: meta.attendanceDate,
            })
          : await sendSmsAlert({
              toMobile: parent.mobile,
              message: smsText,
              smsEnabled,
              studentName,
              subject: meta.subject,
              date: meta.attendanceDate,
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
          const finalStatus =
            outcome.status === "delivered"
              ? "delivered"
              : outcome.status === "sent"
                ? "sent"
                : "accepted";

          await updateDeliveryRecord(lockedDoc._id, {
            deliveryStatus: finalStatus,
            "deliveryMeta.attempts": nextAttempts,
            "deliveryMeta.lastAttemptAt": now,
            "deliveryMeta.acceptedAt": now,
            ...(finalStatus === "sent" || finalStatus === "delivered"
              ? { "deliveryMeta.sentAt": now }
              : {}),
            ...(finalStatus === "delivered"
              ? { "deliveryMeta.deliveredAt": now }
              : {}),
            "deliveryMeta.provider": outcome.provider || "sms",
            "deliveryMeta.providerMessageId": outcome.providerMessageId || "",
            "deliveryMeta.providerStatus": outcome.providerStatus || "queued",
            "deliveryMeta.providerErrorCode": "",
            "deliveryMeta.errorReason": "",
          });

          if (finalStatus === "accepted") stats.accepted += 1;
          else stats.sent += 1;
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

/**
 * Find active students eligible for a StudyMaterial based strictly on:
 * institutionCode, course, academicYear, semester, section, and enrolled Subject ObjectId.
 * Intentionally excludes department matching to support cross-department enrollment.
 */
const findEligibleStudentsForStudyMaterial = async (material) => {
  if (!material || !material.subject) {
    return [];
  }

  return Student.find({
    institutionCode: exactRegex(material.institutionCode),
    course: exactRegex(material.course),
    academicYear: exactRegex(material.academicYear),
    semester: exactRegex(material.semester),
    section: exactRegex(material.section),
    selectedSubjects: material.subject,
    status: "Active",
  })
    .select("_id studentId firstName lastName institutionCode")
    .lean();
};

const buildStudyMaterialDedupeKey = (materialId, studentId) =>
  `study_material:${String(materialId)}:${String(studentId)}:in_app`;

/**
 * Dispatch deduplicated in-app notifications to eligible students when a study material is uploaded.
 * Never throws, ensuring notification errors cannot corrupt or fail the uploaded material record.
 */
const sendStudyMaterialNotifications = async ({
  material,
  teacher = null,
  students = null,
} = {}) => {
  const summary = {
    totalEligible: 0,
    sent: 0,
    skippedDuplicates: 0,
    failed: 0,
  };

  if (!material || !material._id) {
    return summary;
  }

  try {
    const eligibleStudents = Array.isArray(students)
      ? students
      : await findEligibleStudentsForStudyMaterial(material);

    if (!eligibleStudents.length) {
      return summary;
    }

    // Deduplicate student recipients in memory before DB check
    const uniqueStudentsMap = new Map();
    for (const student of eligibleStudents) {
      if (student && student._id) {
        uniqueStudentsMap.set(String(student._id), student);
      }
    }

    const uniqueStudents = Array.from(uniqueStudentsMap.values());
    summary.totalEligible = uniqueStudents.length;

    const dedupeKeys = uniqueStudents.map((student) =>
      buildStudyMaterialDedupeKey(material._id, student._id)
    );

    const existingDocs = await Notification.find({
      dedupeKey: { $in: dedupeKeys },
    })
      .select("dedupeKey")
      .lean();

    const existingKeySet = new Set(existingDocs.map((doc) => doc.dedupeKey));

    const typeLabel =
      STUDY_MATERIAL_TYPE_LABELS[material.materialType] || "study resources";
    const subjectLabel = material.subjectName || "your subject";
    const materialLink = `/student/dashboard/study-materials?materialId=${String(
      material._id
    )}`;

    const docsToInsert = [];

    for (const student of uniqueStudents) {
      const dedupeKey = buildStudyMaterialDedupeKey(material._id, student._id);
      if (existingKeySet.has(dedupeKey)) {
        summary.skippedDuplicates += 1;
        continue;
      }

      docsToInsert.push({
        recipient: student._id,
        recipientModel: "Student",
        recipientRole: "student",
        sender: teacher?._id || material.teacher || null,
        senderModel: teacher?._id || material.teacher ? "Teacher" : "System",
        title: "New Study Material Available",
        message: `Your teacher has uploaded new ${subjectLabel} ${typeLabel}. Visit Study Materials to access them.`,
        type: "study_material",
        channel: "in_app",
        deliveryStatus: "sent",
        dedupeKey,
        deliveryMeta: {
          subject: subjectLabel,
          course: material.course || "",
          section: material.section || "",
          teacherAssignmentId: material.teacherAssignment || null,
          sentAt: new Date(),
        },
        relatedStudent: student._id,
        relatedStudyMaterial: material._id,
        link: materialLink,
        institutionCode: String(
          material.institutionCode || student.institutionCode || ""
        )
          .trim()
          .toUpperCase(),
        priority: "medium",
      });
    }

    if (!docsToInsert.length) {
      return summary;
    }

    try {
      const inserted = await Notification.insertMany(docsToInsert, {
        ordered: false,
      });
      summary.sent = inserted.length;
    } catch (insertError) {
      if (insertError?.insertedDocs) {
        summary.sent = insertError.insertedDocs.length;
      }
      if (Array.isArray(insertError?.writeErrors)) {
        for (const writeErr of insertError.writeErrors) {
          if (writeErr.code === 11000) {
            summary.skippedDuplicates += 1;
          } else {
            summary.failed += 1;
          }
        }
      } else if (insertError?.code === 11000) {
        summary.skippedDuplicates += docsToInsert.length - summary.sent;
      } else {
        summary.failed += docsToInsert.length - summary.sent;
        console.error(
          "Study material notification insert warning:",
          sanitizeErrorMessage(insertError)
        );
      }
    }

    return summary;
  } catch (error) {
    console.error(
      "Study material notification dispatch error:",
      sanitizeErrorMessage(error)
    );
    return {
      ...summary,
      failed: summary.totalEligible - summary.sent - summary.skippedDuplicates,
    };
  }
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

  findEligibleStudentsForStudyMaterial,
  sendStudyMaterialNotifications,
  sendAbsenceNotifications,
  sendEmailAlert,
  sendSmsAlert,
  normalizeIndianMobile,
  formatIndianE164,
  buildAbsenceSmsText,
  resetMailTransporter,
  retryFailedNotifications,
  syncSmsDeliveryStatus,
  processTextbeeStatusWebhook,
  processPlivoStatusWebhook,
};

module.exports = notificationService;