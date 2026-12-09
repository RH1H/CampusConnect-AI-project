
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

const normalizeLower = (value) =>
  String(value ?? "").trim().toLowerCase();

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

const fetchWithTimeout = async (
  url,
  options = {},
  timeoutMs = DEFAULT_TIMEOUT_MS
) => {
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
  if (
    explicit &&
    ["textbee", "plivo", "fast2sms", "twilio"].includes(explicit)
  ) {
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
    process.env.PLIVO_STATUS_CALLBACK_URL ||
    process.env.SMS_STATUS_CALLBACK_URL;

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
    throw new Error(
      data.error || data.message || `Plivo HTTP ${response.status}`
    );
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
    process.env.TWILIO_STATUS_CALLBACK_URL ||
    process.env.SMS_STATUS_CALLBACK_URL;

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
  if (
    ["queued", "accepted", "sending", "pending", "dispatched"].includes(state)
  ) {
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
      throw new Error(
        data.error || data.message || `Plivo status HTTP ${response.status}`
      );
    }

    return {
      providerState: String(data.message_state || "queued").toLowerCase(),
      errorCode:
        data.error_code && data.error_code !== "000"
          ? String(data.error_code)
          : "",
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

const dispatchChannelForAlert = async ({ alert, channel, options = {} }) => {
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
      const mappedStatus = mapProviderStateToDeliveryStatus(
        statusInfo.providerState
      );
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

const processTextbeeStatusWebhook = async (payload = {}) => {
  const smsBatchId = String(payload.smsBatchId || "").trim();
  const rawEvent = String(payload.webhookEvent || payload.event || "")
    .trim()
    .toUpperCase();
  let providerState = String(payload.status || "").trim().toLowerCase();

  if (!providerState && rawEvent === "MESSAGE_SENT") providerState = "sent";
  if (!providerState && rawEvent === "MESSAGE_DELIVERED")
    providerState = "delivered";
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

const processPlivoStatusWebhook = async (payload = {}) => {
  const messageUuid = String(
    payload.MessageUUID || payload.message_uuid || ""
  ).trim();
  const providerState = String(payload.Status || payload.status || "")
    .trim()
    .toLowerCase();
  const errorCode = String(
    payload.ErrorCode || payload.error_code || ""
  ).trim();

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
        `${parent.firstName || ""} ${parent.lastName || ""}`.trim() ||
        "Parent";
      const studentName =
        `${student.firstName || ""} ${student.lastName || ""}`.trim();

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

// ==========================================
// EXAM SCHEDULE NOTIFICATIONS - PHASE 2
// ==========================================

const sendExamScheduleNotifications = async ({
  exam,
  action = "published",
  adminId = null,
}) => {
  const summary = {
    studentsNotified: 0,
    teachersNotified: 0,
    parentsNotified: 0,
  };

  if (
    !exam?._id ||
    !exam.institutionCode ||
    !["published", "updated", "cancelled"].includes(action)
  ) {
    return summary;
  }

  try {
    const TeacherAssignment = require("../models/TeacherAssignment");

    const query = {
      institutionCode: exactRegex(exam.institutionCode),
      course: exactRegex(exam.course),
      academicYear: exactRegex(exam.academicYear),
      semester: exactRegex(exam.semester),
      section: exactRegex(exam.section),
      status: "Active",
    };

    const [students, assignments] = await Promise.all([
      Student.find({
        ...query,
        ...(exam.subject
          ? { selectedSubjects: exam.subject._id || exam.subject }
          : {}),
      })
        .select("_id")
        .lean(),
      TeacherAssignment.find(query).select("teacher").lean(),
    ]);

    const parents = await Parent.find({
      student: { $in: students.map((s) => s._id) },
      institutionCode: query.institutionCode,
      status: "Active",
    })
      .select("_id student notificationPreferences")
      .lean();

    const title = {
      published: "New Exam Scheduled",
      updated: "Exam Schedule Updated",
      cancelled: "Exam Cancelled",
    }[action];

    const date = new Date(exam.examDate).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Kolkata",
    });

    const message =
      action === "cancelled"
        ? `The examination for ${exam.subjectName} (${exam.subjectCode}) scheduled on ${date} has been cancelled.`
        : `The ${exam.examName} for ${exam.subjectName} (${exam.subjectCode}) is scheduled on ${date} from ${exam.startTime} to ${exam.endTime} at ${exam.examHall}.`;

    const revision = exam.updatedAt
      ? new Date(exam.updatedAt).getTime()
      : "initial";

    const docs = [];

    const add = (id, model, heading, text, link, relatedStudent = null) =>
      docs.push({
        recipient: id,
        recipientModel: model,
        recipientRole: model.toLowerCase(),
        sender: adminId,
        senderModel: adminId ? "Admin" : "System",
        title: heading,
        message: text,
        type: "exam",
        channel: "in_app",
        deliveryStatus: "sent",
        dedupeKey:
          action === "updated"
            ? `exam:${exam._id}:${model}:${id}:updated:${revision}`
            : `exam:${exam._id}:${model}:${id}:${action}`,
        relatedExam: exam._id,
        relatedStudent,
        link,
        institutionCode: exam.institutionCode,
        priority: "high",
      });

    for (const student of students) {
      add(
        student._id,
        "Student",
        title,
        message,
        "/student/dashboard/examinations",
        student._id
      );
    }

    const uniqueTeachers = new Set(
      assignments
        .filter((assignment) => assignment.teacher)
        .map((assignment) => String(assignment.teacher))
    );

    for (const teacherId of uniqueTeachers) {
      add(
        teacherId,
        "Teacher",
        `Faculty Notice: ${title}`,
        `Examination notice for your class (${exam.course} Sec ${exam.section}): ${message}`,
        "/teacher/dashboard/academic-calendar"
      );
    }

    for (const parent of parents) {
      if (parent.notificationPreferences?.inApp !== false) {
        add(
          parent._id,
          "Parent",
          `Child Exam Notice: ${title}`,
          message,
          "/parent/dashboard/academic-calendar",
          parent.student
        );
      }
    }

    for (const doc of docs) {
      try {
        await Notification.create(doc);
        summary[`${doc.recipientRole}sNotified`] += 1;
      } catch (error) {
        if (error?.code !== 11000) {
          console.error(
            "Exam notification insert error:",
            sanitizeErrorMessage(error)
          );
        }
      }
    }
  } catch (error) {
    console.error("Exam notification error:", sanitizeErrorMessage(error));
  }

  return summary;
};

// ==========================================
// AUTOMATIC EXAM REMINDERS - PHASE 2
// ==========================================

const EXAM_TIME_ZONE = "Asia/Kolkata";
const EXAM_REMINDER_INTERVAL_MS = 30 * 60 * 1000;
const EXAM_REMINDER_HOURS = 24;

const getExamStartDateTime = (exam) => {
  if (!exam?.examDate || !exam?.startTime) {
    return null;
  }

  const examDate = new Date(exam.examDate);
  if (Number.isNaN(examDate.getTime())) {
    return null;
  }

  const startTime = String(exam.startTime).trim();
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)) {
    return null;
  }

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: EXAM_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(examDate);

  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;

  if (!year || !month || !day) {
    return null;
  }

  const examStart = new Date(`${year}-${month}-${day}T${startTime}:00+05:30`);
  if (Number.isNaN(examStart.getTime())) {
    return null;
  }

  return examStart;
};

const formatExamReminderDate = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: EXAM_TIME_ZONE,
  });
};

let examReminderRunning = false;

const dispatchDueExamReminders = async (
  hoursAhead = EXAM_REMINDER_HOURS
) => {
  const summary = {
    checkedExams: 0,
    eligibleExams: 0,
    studentsNotified: 0,
    parentsNotified: 0,
    teachersNotified: 0,
    skippedDuplicates: 0,
    failed: 0,
  };

  if (examReminderRunning) {
    return {
      ...summary,
      skipped: true,
      reason: "Exam reminder dispatch already running.",
    };
  }

  const reminderHours = Number(hoursAhead);
  if (!Number.isFinite(reminderHours) || reminderHours <= 0) {
    return {
      ...summary,
      skipped: true,
      reason: "Invalid reminder duration.",
    };
  }

  examReminderRunning = true;

  try {
    const ExamSchedule = require("../models/ExamSchedule");
    const TeacherAssignment = require("../models/TeacherAssignment");
    const Teacher = require("../models/Teacher");

    const now = new Date();
    const horizon = new Date(now.getTime() + reminderHours * 60 * 60 * 1000);
    const searchStart = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const searchEnd = new Date(horizon.getTime() + 24 * 60 * 60 * 1000);

    const upcomingExams = await ExamSchedule.find({
      status: "Published",
      examDate: { $gte: searchStart, $lte: searchEnd },
    })
      .sort({ examDate: 1, startTime: 1 })
      .lean();

    summary.checkedExams = upcomingExams.length;

    for (const exam of upcomingExams) {
      try {
        const examStart = getExamStartDateTime(exam);
        if (!examStart) continue;
        if (
          examStart.getTime() <= now.getTime() ||
          examStart.getTime() > horizon.getTime()
        ) {
          continue;
        }

        summary.eligibleExams += 1;

        const cohortQuery = {
          institutionCode: exactRegex(exam.institutionCode),
          course: exactRegex(exam.course),
          academicYear: exactRegex(exam.academicYear),
          semester: exactRegex(exam.semester),
          section: exactRegex(exam.section),
          status: "Active",
        };

        const subjectId = exam.subject?._id || exam.subject;
        const studentQuery = { ...cohortQuery };
        if (subjectId) {
          studentQuery.$or = [
            { selectedSubjects: subjectId },
            { selectedSubjects: { $exists: false } },
            { selectedSubjects: { $size: 0 } },
          ];
        }

        const [students, assignments] = await Promise.all([
          Student.find(studentQuery).select("_id").lean(),
          TeacherAssignment.find(cohortQuery).select("teacher").lean(),
        ]);

        const studentIds = students.map((student) => student._id);
        const teacherIds = [
          ...new Set(
            assignments
              .filter((assignment) => assignment.teacher)
              .map((assignment) => String(assignment.teacher))
          ),
        ];

        const [parents, teachers] = await Promise.all([
          Parent.find({
            student: { $in: studentIds },
            institutionCode: exactRegex(exam.institutionCode),
            status: "Active",
          })
            .select("_id student notificationPreferences")
            .lean(),
          Teacher.find({
            _id: { $in: teacherIds },
            institutionCode: exactRegex(exam.institutionCode),
            status: "Active",
          })
            .select("_id")
            .lean(),
        ]);

        const displayDate = formatExamReminderDate(exam.examDate);
        const remainingMinutes = Math.ceil(
          (examStart.getTime() - Date.now()) / (60 * 1000)
        );
        if (remainingMinutes <= 0) continue;

        const remainingHours = Math.floor(remainingMinutes / 60);
        const remainingMins = remainingMinutes % 60;
        const remainingText =
          remainingHours > 0
            ? `${remainingHours} hour(s) and ${remainingMins} minute(s)`
            : `${remainingMins} minute(s)`;

        const message =
          `Reminder: ${exam.examName} for ${exam.subjectName} (${exam.subjectCode}) ` +
          `is scheduled on ${displayDate} from ${exam.startTime} to ${exam.endTime} IST ` +
          `at ${exam.examHall}. The examination starts in approximately ${remainingText}. ` +
          `Please report 15 minutes before the exam.`;

        const docs = [];

        const addReminder = ({
          recipient,
          recipientModel,
          recipientRole,
          title,
          link,
          relatedStudent = null,
          priority = "high",
        }) => {
          docs.push({
            recipient,
            recipientModel,
            recipientRole,
            sender: null,
            senderModel: "System",
            title,
            message,
            type: "exam",
            channel: "in_app",
            deliveryStatus: "sent",
            dedupeKey: `exam_reminder:${exam._id}:${recipientModel}:${recipient}`,
            relatedExam: exam._id,
            relatedStudent,
            institutionCode: exam.institutionCode,
            link,
            priority,
            isRead: false,
            deliveryMeta: {
              provider: "in_app",
              attempts: 1,
              lastAttemptAt: new Date(),
              sentAt: new Date(),
              deliveredAt: new Date(),
            },
          });
        };

        for (const student of students) {
          addReminder({
            recipient: student._id,
            recipientModel: "Student",
            recipientRole: "student",
            title: "Upcoming Examination Reminder",
            relatedStudent: student._id,
            link: "/student/dashboard/examinations",
            priority: "high",
          });
        }

        for (const parent of parents) {
          if (parent.notificationPreferences?.inApp === false) continue;
          addReminder({
            recipient: parent._id,
            recipientModel: "Parent",
            recipientRole: "parent",
            title: "Child Examination Reminder",
            relatedStudent: parent.student,
            link: "/parent/dashboard/academic-calendar",
            priority: "high",
          });
        }

        for (const teacher of teachers) {
          addReminder({
            recipient: teacher._id,
            recipientModel: "Teacher",
            recipientRole: "teacher",
            title: "Class Examination Reminder",
            link: "/teacher/dashboard/academic-calendar",
            priority: "medium",
          });
        }

        const currentExam = await ExamSchedule.findById(exam._id)
          .select("status examDate startTime updatedAt")
          .lean();

        if (
          !currentExam ||
          currentExam.status !== "Published" ||
          String(currentExam.updatedAt) !== String(exam.updatedAt)
        ) {
          continue;
        }

        for (const doc of docs) {
          try {
            await Notification.create(doc);
            if (doc.recipientRole === "student") summary.studentsNotified += 1;
            if (doc.recipientRole === "parent") summary.parentsNotified += 1;
            if (doc.recipientRole === "teacher") summary.teachersNotified += 1;
          } catch (error) {
            if (error?.code === 11000) {
              summary.skippedDuplicates += 1;
            } else {
              summary.failed += 1;
              console.error(
                "Exam reminder insert error:",
                sanitizeErrorMessage(error)
              );
            }
          }
        }
      } catch (error) {
        summary.failed += 1;
        console.error(
          "Individual exam reminder error:",
          sanitizeErrorMessage(error)
        );
      }
    }

    return summary;
  } catch (error) {
    summary.failed += 1;
    console.error("Exam reminder dispatch error:", sanitizeErrorMessage(error));
    return summary;
  } finally {
    examReminderRunning = false;
  }
};

let reminderIntervalHandle = null;

const startExamReminderScheduler = (
  intervalMs = EXAM_REMINDER_INTERVAL_MS
) => {
  if (reminderIntervalHandle) {
    return reminderIntervalHandle;
  }

  if (process.env.EXAM_REMINDERS_ENABLED === "false") {
    return null;
  }

  const interval = Number(intervalMs);
  if (
    !Number.isFinite(interval) ||
    interval < 1000 ||
    interval > 2147483647
  ) {
    throw new Error("Invalid exam reminder scheduler interval.");
  }

  const runScheduler = () => {
    dispatchDueExamReminders().catch((error) => {
      console.error(
        "Exam reminder scheduler error:",
        sanitizeErrorMessage(error)
      );
    });
  };

  runScheduler();
  reminderIntervalHandle = setInterval(runScheduler, interval);
  return reminderIntervalHandle;
};

const stopExamReminderScheduler = () => {
  if (reminderIntervalHandle) {
    clearInterval(reminderIntervalHandle);
    reminderIntervalHandle = null;
  }
};

// ==========================================
// ACADEMIC EVENT NOTIFICATIONS - PHASE 2
// ==========================================

const sendAcademicEventNotifications = async (event, adminId = null) => {
  if (
    !event?._id ||
    !event.institutionCode ||
    event.status !== "Published"
  ) {
    return;
  }

  try {
    const query = {
      institutionCode: exactRegex(event.institutionCode),
      status: "Active",
    };

    for (const field of ["course", "academicYear", "semester", "section"]) {
      if (event[field]) {
        query[field] = exactRegex(event[field]);
      }
    }

    if (!["All", "Students"].includes(event.targetAudience)) {
      return;
    }

    const students = await Student.find(query).select("_id").lean();

    const date = new Date(event.startDate).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Kolkata",
    });

    for (const student of students) {
      try {
        await Notification.create({
          recipient: student._id,
          recipientModel: "Student",
          recipientRole: "student",
          sender: adminId,
          senderModel: adminId ? "Admin" : "System",
          title: `Academic Event: ${event.title}`,
          message: `${event.category} - ${event.title} is scheduled on ${date}. Venue: ${event.venue}`,
          type: "academic_event",
          channel: "in_app",
          deliveryStatus: "sent",
          dedupeKey: `event:${event._id}:${student._id}`,
          relatedEvent: event._id,
          link: "/student/dashboard/academic-calendar",
          institutionCode: event.institutionCode,
          priority: event.category === "Holiday" ? "medium" : "low",
        });
      } catch (error) {
        if (error?.code !== 11000) {
          console.error(
            "Academic event notification insert error:",
            sanitizeErrorMessage(error)
          );
        }
      }
    }
  } catch (error) {
    console.error(
      "Academic event notification error:",
      sanitizeErrorMessage(error)
    );
  }
};

// ==========================================
// LEAVE MANAGEMENT NOTIFICATIONS - PHASE 3
// ==========================================

const findEligibleTeachersForStudent = async (student) => {
  if (!student?._id || !student.institutionCode) {
    return [];
  }

  const TeacherAssignment = require("../models/TeacherAssignment");
  const Subject = require("../models/Subject");
  const Teacher = require("../models/Teacher");

  const [assignments, subjects] = await Promise.all([
    TeacherAssignment.find({
      institutionCode: exactRegex(student.institutionCode),
      course: exactRegex(student.course),
      academicYear: exactRegex(student.academicYear),
      semester: exactRegex(student.semester),
      section: exactRegex(student.section),
      status: "Active",
    })
      .select("teacher department subject")
      .lean(),
    Subject.find({
      institutionCode: exactRegex(student.institutionCode),
      course: exactRegex(student.course),
      academicYear: exactRegex(student.academicYear),
      semester: exactRegex(student.semester),
      status: "Active",
    })
      .select("_id name subjectType")
      .lean(),
  ]);

  if (!assignments.length) {
    return [];
  }

  const selectedSubjectIds = new Set(
    (student.selectedSubjects || []).map((id) => String(id?._id || id))
  );

  const eligibleTeacherIds = new Set();

  for (const assignment of assignments) {
    if (!assignment.teacher) continue;

    const assignedSubject = subjects.find(
      (subj) => normalizeLower(subj.name) === normalizeLower(assignment.subject)
    );

    let matches = false;
    if (assignedSubject?.subjectType === "Elective") {
      matches = selectedSubjectIds.has(String(assignedSubject._id));
    } else if (assignedSubject && assignment.department) {
      matches =
        selectedSubjectIds.has(String(assignedSubject._id)) ||
        normalizeLower(student.department) ===
          normalizeLower(assignment.department);
    } else if (assignedSubject) {
      matches = selectedSubjectIds.has(String(assignedSubject._id));
    } else if (assignment.department) {
      matches =
        normalizeLower(student.department) ===
        normalizeLower(assignment.department);
    } else {
      matches = true;
    }

    if (matches) {
      eligibleTeacherIds.add(String(assignment.teacher));
    }
  }

  if (!eligibleTeacherIds.size) {
    return [];
  }

  return Teacher.find({
    _id: { $in: Array.from(eligibleTeacherIds) },
    institutionCode: exactRegex(student.institutionCode),
    status: "Active",
  })
    .select("_id teacherId firstName lastName email institutionCode")
    .lean();
};

const formatLeaveDateRange = (leave) => {
  const startLabel = formatDisplayDate(leave.startDateKey);
  const endLabel = formatDisplayDate(leave.endDateKey);
  return leave.startDateKey === leave.endDateKey
    ? startLabel
    : `${startLabel} to ${endLabel}`;
};

const buildLeaveDecisionEmailContent = ({
  recipientName,
  studentName,
  studentId,
  leave,
  reviewerName,
}) => {
  const dateRange = formatLeaveDateRange(leave);
  const isApproved = leave.status === "Approved";
  const badgeBg = isApproved ? "#dcfce7" : "#fee2e2";
  const badgeColor = isApproved ? "#166534" : "#b91c1c";
  const statusUpper = String(leave.status || "").toUpperCase();

  const emailSubject = `CampusConnect AI · Leave Request ${leave.status}: ${studentName} (${leave.leaveId})`;

  const text = [
    `Dear ${recipientName || "User"},`,
    "",
    `Your leave application (${leave.leaveId}) has been ${leave.status}.`,
    `Student: ${studentName} (${studentId})`,
    `Leave Type: ${leave.leaveType}`,
    `Leave Dates: ${dateRange} (${leave.totalDays} day(s))`,
    `Status: ${leave.status}`,
    reviewerName ? `Reviewed By: ${reviewerName}` : null,
    leave.teacherRemarks ? `Reviewer Remarks: ${leave.teacherRemarks}` : null,
    "",
    `Please log in to CampusConnect AI for full leave details.`,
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
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e2e8f0;">
                <tr>
                  <td style="background:linear-gradient(135deg,#1e3a8a,#2563eb);padding:22px 28px;color:#ffffff;">
                    <div style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.88;font-weight:600;">CampusConnect AI</div>
                    <h1 style="margin:6px 0 0;font-size:20px;font-weight:700;">Leave Application ${escapeHtml(leave.status)}</h1>
                  </td>
                </tr>
                <tr>
                  <td style="padding:26px 28px;">
                    <p style="margin:0 0 14px;font-size:15px;">Dear <strong>${escapeHtml(recipientName || "User")}</strong>,</p>
                    <p style="margin:0 0 18px;font-size:14px;color:#334155;">
                      Leave request <strong>${escapeHtml(leave.leaveId)}</strong> has been marked as
                      <span style="display:inline-block;padding:2px 8px;border-radius:999px;background:${badgeBg};color:${badgeColor};font-weight:700;font-size:12px;">${escapeHtml(statusUpper)}</span>.
                    </p>
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px 18px;margin-bottom:20px;">
                      <tr><td style="padding:6px 0;font-size:13px;color:#64748b;width:140px;">Student</td><td style="padding:6px 0;font-size:13px;font-weight:600;">${escapeHtml(studentName)} (${escapeHtml(studentId)})</td></tr>
                      <tr><td style="padding:6px 0;font-size:13px;color:#64748b;">Leave Type</td><td style="padding:6px 0;font-size:13px;font-weight:600;">${escapeHtml(leave.leaveType)}</td></tr>
                      <tr><td style="padding:6px 0;font-size:13px;color:#64748b;">Leave Dates</td><td style="padding:6px 0;font-size:13px;font-weight:600;">${escapeHtml(dateRange)} (${escapeHtml(leave.totalDays)} day(s))</td></tr>
                      <tr><td style="padding:6px 0;font-size:13px;color:#64748b;">Reviewed By</td><td style="padding:6px 0;font-size:13px;font-weight:600;">${escapeHtml(reviewerName || "Faculty")}</td></tr>
                      ${
                        leave.teacherRemarks
                          ? `<tr><td style="padding:6px 0;font-size:13px;color:#64748b;">Remarks</td><td style="padding:6px 0;font-size:13px;">${escapeHtml(leave.teacherRemarks)}</td></tr>`
                          : ""
                      }
                    </table>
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

const sendLeaveSubmittedNotifications = async ({
  leave,
  student,
  appliedByRole = "student",
  parent = null,
} = {}) => {
  const summary = {
    teachersNotified: 0,
    skippedDuplicates: 0,
    failed: 0,
  };

  if (!leave?._id || !student?._id) {
    return summary;
  }

  try {
    const eligibleTeachers = await findEligibleTeachersForStudent(student);
    if (!eligibleTeachers.length) {
      return summary;
    }

    const studentName = `${student.firstName || ""} ${student.lastName || ""}`.trim();
    const dateRange = formatLeaveDateRange(leave);
    const applicantNote =
      appliedByRole === "parent" && parent
        ? ` (submitted by parent ${`${parent.firstName || ""} ${parent.lastName || ""}`.trim()})`
        : "";

    const senderId =
      appliedByRole === "parent" && parent?._id ? parent._id : student._id;
    const senderModel =
      appliedByRole === "parent" && parent?._id ? "Parent" : "Student";

    for (const teacher of eligibleTeachers) {
      const dedupeKey = `leave_submitted:${leave._id}:Teacher:${teacher._id}:in_app`;
      try {
        await Notification.create({
          recipient: teacher._id,
          recipientModel: "Teacher",
          recipientRole: "teacher",
          sender: senderId,
          senderModel,
          title: `New Leave Request (${leave.leaveType})`,
          message: `${studentName} (${student.studentId})${applicantNote} requested ${leave.leaveType} leave for ${dateRange} (${leave.totalDays} day(s)). Reason: ${leave.reason}`,
          type: "leave",
          channel: "in_app",
          deliveryStatus: "sent",
          dedupeKey,
          relatedStudent: student._id,
          relatedLeave: leave._id,
          link: "/teacher/dashboard/leave-requests",
          institutionCode: leave.institutionCode,
          priority: leave.leaveType === "Family Emergency" ? "high" : "medium",
          deliveryMeta: {
            course: leave.course,
            section: leave.section,
            sentAt: new Date(),
          },
        });
        summary.teachersNotified += 1;
      } catch (err) {
        if (err?.code === 11000) {
          summary.skippedDuplicates += 1;
        } else {
          summary.failed += 1;
          console.error(
            "Leave submitted notification error:",
            sanitizeErrorMessage(err)
          );
        }
      }
    }
  } catch (error) {
    console.error(
      "Leave submitted notification dispatch error:",
      sanitizeErrorMessage(error)
    );
  }

  return summary;
};

const sendLeaveDecisionNotifications = async ({
  leave,
  student,
  teacher,
} = {}) => {
  const summary = {
    studentNotified: false,
    parentsInApp: 0,
    parentsEmail: 0,
    parentsSms: 0,
    skippedDuplicates: 0,
    skippedPreferences: 0,
    failed: 0,
  };

  if (
    !leave?._id ||
    !student?._id ||
    !["Approved", "Rejected"].includes(leave.status)
  ) {
    return summary;
  }

  try {
    const studentName = `${student.firstName || ""} ${student.lastName || ""}`.trim();
    const reviewerName =
      `${teacher?.firstName || ""} ${teacher?.lastName || ""}`.trim() ||
      leave.reviewedByName ||
      "Faculty";
    const dateRange = formatLeaveDateRange(leave);
    const remarksText = leave.teacherRemarks
      ? ` Remarks: ${leave.teacherRemarks}`
      : "";

    const title = `Leave Request ${leave.status}`;
    const message = `Leave request ${leave.leaveId} (${leave.leaveType}) for ${dateRange} (${leave.totalDays} day(s)) was ${leave.status} by ${reviewerName}.${remarksText}`;

    try {
      await Notification.create({
        recipient: student._id,
        recipientModel: "Student",
        recipientRole: "student",
        sender: teacher?._id || null,
        senderModel: teacher?._id ? "Teacher" : "System",
        title,
        message,
        type: "leave",
        channel: "in_app",
        deliveryStatus: "sent",
        dedupeKey: `leave_decision:${leave._id}:${leave.status}:Student:${student._id}:in_app`,
        relatedStudent: student._id,
        relatedLeave: leave._id,
        link: "/student/dashboard/leave-management",
        institutionCode: leave.institutionCode,
        priority: "high",
        deliveryMeta: {
          remarks: leave.teacherRemarks || "",
          sentAt: new Date(),
        },
      });
      summary.studentNotified = true;
    } catch (err) {
      if (err?.code === 11000) summary.skippedDuplicates += 1;
      else {
        summary.failed += 1;
        console.error(
          "Leave student notification error:",
          sanitizeErrorMessage(err)
        );
      }
    }

    const parents = await Parent.find({
      student: student._id,
      institutionCode: exactRegex(leave.institutionCode),
      status: "Active",
    })
      .select("firstName lastName email mobile notificationPreferences")
      .lean();

    const fromEmail =
      process.env.SMTP_USER ||
      process.env.EMAIL_USER ||
      "no-reply@campusconnect.ai";

    for (const parent of parents) {
      const parentName =
        `${parent.firstName || ""} ${parent.lastName || ""}`.trim() ||
        "Parent";
      const prefs = parent.notificationPreferences || {};

      if (prefs.inApp !== false) {
        try {
          await Notification.create({
            recipient: parent._id,
            recipientModel: "Parent",
            recipientRole: "parent",
            sender: teacher?._id || null,
            senderModel: teacher?._id ? "Teacher" : "System",
            title: `Child ${title}`,
            message: `${studentName}'s leave (${leave.leaveType}) for ${dateRange} was ${leave.status} by ${reviewerName}.${remarksText}`,
            type: "leave",
            channel: "in_app",
            deliveryStatus: "sent",
            dedupeKey: `leave_decision:${leave._id}:${leave.status}:Parent:${parent._id}:in_app`,
            relatedStudent: student._id,
            relatedLeave: leave._id,
            link: "/parent/dashboard/leave-management",
            institutionCode: leave.institutionCode,
            priority: "high",
            deliveryMeta: {
              remarks: leave.teacherRemarks || "",
              sentAt: new Date(),
            },
          });
          summary.parentsInApp += 1;
        } catch (err) {
          if (err?.code === 11000) summary.skippedDuplicates += 1;
          else summary.failed += 1;
        }
      } else {
        summary.skippedPreferences += 1;
      }

      const emailDedupeKey = `leave_decision:${leave._id}:${leave.status}:Parent:${parent._id}:email`;
      if (
        prefs.email !== false &&
        process.env.EMAIL_ENABLED !== "false" &&
        parent.email
      ) {
        const transporter = getMailTransporter();
        if (transporter) {
          try {
            const reserved = await Notification.create({
              recipient: parent._id,
              recipientModel: "Parent",
              recipientRole: "parent",
              sender: teacher?._id || null,
              senderModel: teacher?._id ? "Teacher" : "System",
              title: `Child ${title}`,
              message,
              type: "leave",
              channel: "email",
              deliveryStatus: "pending",
              dedupeKey: emailDedupeKey,
              relatedStudent: student._id,
              relatedLeave: leave._id,
              institutionCode: leave.institutionCode,
              priority: "high",
            });

            try {
              const { emailSubject, text, html } =
                buildLeaveDecisionEmailContent({
                  recipientName: parentName,
                  studentName,
                  studentId: student.studentId,
                  leave,
                  reviewerName,
                });

              await transporter.sendMail({
                from: `"CampusConnect AI" <${fromEmail}>`,
                to: parent.email,
                subject: emailSubject,
                text,
                html,
              });

              await updateDeliveryRecord(reserved._id, {
                deliveryStatus: "sent",
                "deliveryMeta.attempts": 1,
                "deliveryMeta.sentAt": new Date(),
              });
              summary.parentsEmail += 1;
            } catch (sendErr) {
              await updateDeliveryRecord(reserved._id, {
                deliveryStatus: "failed",
                "deliveryMeta.attempts": 1,
                "deliveryMeta.errorReason": sanitizeErrorMessage(sendErr),
              });
              summary.failed += 1;
            }
          } catch (err) {
            if (err?.code === 11000) summary.skippedDuplicates += 1;
            else summary.failed += 1;
          }
        }
      } else if (prefs.email === false) {
        summary.skippedPreferences += 1;
      }

      const smsDedupeKey = `leave_decision:${leave._id}:${leave.status}:Parent:${parent._id}:sms`;
      if (
        prefs.sms !== false &&
        process.env.SMS_ENABLED !== "false" &&
        parent.mobile
      ) {
        try {
          const smsMessage = `CampusConnect AI: Leave (${leave.leaveId}) for ${studentName} (${dateRange}) is ${leave.status} by ${reviewerName}.${remarksText}`;
          const reserved = await Notification.create({
            recipient: parent._id,
            recipientModel: "Parent",
            recipientRole: "parent",
            sender: teacher?._id || null,
            senderModel: teacher?._id ? "Teacher" : "System",
            title: `Child ${title}`,
            message: smsMessage,
            type: "leave",
            channel: "sms",
            deliveryStatus: "pending",
            dedupeKey: smsDedupeKey,
            relatedStudent: student._id,
            relatedLeave: leave._id,
            institutionCode: leave.institutionCode,
            priority: "high",
          });

          try {
            const outcome = await sendSmsAlert({
              toMobile: parent.mobile,
              message: smsMessage,
              smsEnabled: true,
              studentName,
              subject: `${leave.leaveType} Leave`,
              date: leave.startDateKey,
            });

            if (outcome.status === "skipped") {
              await updateDeliveryRecord(reserved._id, {
                deliveryStatus: "skipped",
                "deliveryMeta.skippedReason": outcome.reason || "Skipped",
              });
            } else {
              await updateDeliveryRecord(reserved._id, {
                deliveryStatus: outcome.status || "accepted",
                "deliveryMeta.provider": outcome.provider || "sms",
                "deliveryMeta.providerMessageId":
                  outcome.providerMessageId || "",
                "deliveryMeta.providerStatus":
                  outcome.providerStatus || "queued",
                "deliveryMeta.attempts": 1,
                "deliveryMeta.acceptedAt": new Date(),
              });
              summary.parentsSms += 1;
            }
          } catch (smsErr) {
            await updateDeliveryRecord(reserved._id, {
              deliveryStatus: "failed",
              "deliveryMeta.attempts": 1,
              "deliveryMeta.errorReason": sanitizeErrorMessage(smsErr),
            });
            summary.failed += 1;
          }
        } catch (err) {
          if (err?.code === 11000) summary.skippedDuplicates += 1;
          else summary.failed += 1;
        }
      } else if (prefs.sms === false) {
        summary.skippedPreferences += 1;
      }
    }
  } catch (error) {
    console.error(
      "Leave decision notification dispatch error:",
      sanitizeErrorMessage(error)
    );
  }

  return summary;
};

// ==========================================
// ASSIGNMENT SUBMISSION & EVALUATION ALERTS
// ==========================================

const createNotificationSafe = async (doc) => {
  try {
    if (doc.dedupeKey) {
      const exists = await Notification.exists({ dedupeKey: doc.dedupeKey });
      if (exists) {
        return { created: false, duplicate: true };
      }
    }
    const created = await Notification.create(doc);
    return { created: true, duplicate: false, doc: created };
  } catch (err) {
    if (err?.code === 11000) {
      return { created: false, duplicate: true };
    }
    console.error("Assignment notification error:", sanitizeErrorMessage(err));
    return { created: false, duplicate: false };
  }
};

const sendAssignmentCreatedNotifications = async ({
  assignment,
  students = [],
  teacher = null,
} = {}) => {
  const summary = { sent: 0, skippedDuplicates: 0 };
  if (!assignment?._id || !Array.isArray(students) || !students.length) {
    return summary;
  }

  const dueLabel = assignment.submissionDeadline
    ? new Date(assignment.submissionDeadline).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Kolkata",
      })
    : "soon";

  const seenIds = new Set();
  for (const student of students) {
    if (!student?._id) continue;
    const sId = String(student._id);
    if (seenIds.has(sId)) continue;
    seenIds.add(sId);

    const outcome = await createNotificationSafe({
      recipient: student._id,
      recipientModel: "Student",
      recipientRole: "student",
      sender: teacher?._id || assignment.teacher || null,
      senderModel: teacher?._id || assignment.teacher ? "Teacher" : "System",
      title: `New Assignment: ${assignment.title}`,
      message: `Assignment "${assignment.title}" for ${assignment.subject} is due on ${dueLabel}.`,
      type: "assignment",
      channel: "in_app",
      deliveryStatus: "sent",
      dedupeKey: `assignment_created:${assignment._id}:Student:${sId}:in_app`,
      relatedStudent: student._id,
      relatedAssignment: assignment._id,
      link: `/student/dashboard/assignments/${assignment._id}`,
      institutionCode: String(assignment.institutionCode || "")
        .trim()
        .toUpperCase(),
      priority: "medium",
      deliveryMeta: {
        subject: assignment.subject || "",
        course: assignment.course || "",
        section: assignment.section || "",
        sentAt: new Date(),
      },
    });
    if (outcome.created) summary.sent += 1;
    if (outcome.duplicate) summary.skippedDuplicates += 1;
  }

  return summary;
};

const sendAssignmentSubmittedNotification = async ({
  assignment,
  submission,
  student,
} = {}) => {
  if (
    !assignment?._id ||
    !assignment.teacher ||
    !submission?._id ||
    !student?._id
  ) {
    return { sent: false };
  }

  const studentName =
    `${student.firstName || ""} ${student.lastName || ""}`.trim() ||
    student.studentId;
  const submittedTime = new Date(
    submission.submittedAt || Date.now()
  ).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
  const rev = Number(submission.resubmissionCount || 0);
  const lateNote = submission.lateSubmission ? " (Late Submission)" : "";

  const outcome = await createNotificationSafe({
    recipient: assignment.teacher,
    recipientModel: "Teacher",
    recipientRole: "teacher",
    sender: student._id,
    senderModel: "Student",
    title: `${rev > 0 ? "Resubmitted" : "New"} Assignment Submission`,
    message: `${studentName} (${student.studentId}) submitted "${assignment.title}" (${assignment.subject}) on ${submittedTime}${lateNote}.`,
    type: "assignment",
    channel: "in_app",
    deliveryStatus: "sent",
    dedupeKey: `assignment_submitted:${submission._id}:rev${rev}:Teacher:${assignment.teacher}:in_app`,
    relatedStudent: student._id,
    relatedAssignment: assignment._id,
    link: "/teacher/dashboard/assignments",
    institutionCode: String(assignment.institutionCode || "")
      .trim()
      .toUpperCase(),
    priority: submission.lateSubmission ? "high" : "medium",
    deliveryMeta: {
      subject: assignment.subject || "",
      course: assignment.course || "",
      section: assignment.section || "",
      sentAt: new Date(),
    },
  });

  return { sent: outcome.created, duplicate: outcome.duplicate };
};

const sendAssignmentEvaluatedNotifications = async ({
  assignment,
  submission,
  student,
  teacher = null,
} = {}) => {
  const summary = {
    studentNotified: false,
    parentsInApp: 0,
    parentsEmail: 0,
    skippedDuplicates: 0,
    skippedPreferences: 0,
  };

  if (!assignment?._id || !submission?._id || !student?._id) {
    return summary;
  }

  const studentName =
    `${student.firstName || ""} ${student.lastName || ""}`.trim() ||
    student.studentId;
  const maxMarks = assignment.maxMarks || submission.maxMarks || 100;
  const hasFeedback = Boolean(
    String(submission.teacherRemarks || submission.feedback || "").trim()
  );
  const feedbackNote = hasFeedback
    ? " Teacher feedback is available."
    : "";
  const gradeLabel = submission.grade ? ` (Grade ${submission.grade})` : "";
  const evalRevision = submission.evaluatedAt
    ? new Date(submission.evaluatedAt).getTime()
    : Date.now();

  const stuOutcome = await createNotificationSafe({
    recipient: student._id,
    recipientModel: "Student",
    recipientRole: "student",
    sender: teacher?._id || assignment.teacher || null,
    senderModel: "Teacher",
    title: `Assignment Evaluated: ${assignment.title}`,
    message: `Your submission for "${assignment.title}" (${assignment.subject}) was evaluated: ${submission.marks}/${maxMarks}${gradeLabel}.${feedbackNote}`,
    type: "assignment",
    channel: "in_app",
    deliveryStatus: "sent",
    dedupeKey: `assignment_evaluated:${submission._id}:${evalRevision}:Student:${student._id}:in_app`,
    relatedStudent: student._id,
    relatedAssignment: assignment._id,
    link: `/student/dashboard/assignments/${assignment._id}`,
    institutionCode: String(assignment.institutionCode || "")
      .trim()
      .toUpperCase(),
    priority: "high",
    deliveryMeta: {
      subject: assignment.subject || "",
      course: assignment.course || "",
      section: assignment.section || "",
      remarks: String(submission.teacherRemarks || "").slice(0, 200),
      sentAt: new Date(),
    },
  });

  if (stuOutcome.created) summary.studentNotified = true;
  if (stuOutcome.duplicate) summary.skippedDuplicates += 1;

  const parents = await Parent.find({
    student: student._id,
    institutionCode: exactRegex(assignment.institutionCode),
    status: "Active",
  })
    .select("firstName lastName email notificationPreferences")
    .lean();

  const fromEmail =
    process.env.SMTP_USER ||
    process.env.EMAIL_USER ||
    "no-reply@campusconnect.ai";

  for (const parent of parents) {
    const prefs = parent.notificationPreferences || {};
    const parentName =
      `${parent.firstName || ""} ${parent.lastName || ""}`.trim() || "Parent";

    if (prefs.inApp !== false) {
      const pOutcome = await createNotificationSafe({
        recipient: parent._id,
        recipientModel: "Parent",
        recipientRole: "parent",
        sender: teacher?._id || assignment.teacher || null,
        senderModel: "Teacher",
        title: `Assignment Evaluated: ${assignment.title}`,
        message: `${studentName} scored ${submission.marks}/${maxMarks}${gradeLabel} in "${assignment.title}" (${assignment.subject}).${feedbackNote}`,
        type: "assignment",
        channel: "in_app",
        deliveryStatus: "sent",
        dedupeKey: `assignment_evaluated:${submission._id}:${evalRevision}:Parent:${parent._id}:in_app`,
        relatedStudent: student._id,
        relatedAssignment: assignment._id,
        link: "/parent/dashboard/ai-progress",
        institutionCode: String(assignment.institutionCode || "")
          .trim()
          .toUpperCase(),
        priority: "medium",
        deliveryMeta: {
          subject: assignment.subject || "",
          course: assignment.course || "",
          section: assignment.section || "",
          sentAt: new Date(),
        },
      });
      if (pOutcome.created) summary.parentsInApp += 1;
      if (pOutcome.duplicate) summary.skippedDuplicates += 1;
    } else {
      summary.skippedPreferences += 1;
    }

    if (
      prefs.email !== false &&
      process.env.EMAIL_ENABLED !== "false" &&
      parent.email
    ) {
      const transporter = getMailTransporter();
      if (transporter) {
        const emailDedupeKey = `assignment_evaluated:${submission._id}:${evalRevision}:Parent:${parent._id}:email`;
        const emailExists = await Notification.exists({
          dedupeKey: emailDedupeKey,
        });
        if (!emailExists) {
          try {
            const reserved = await Notification.create({
              recipient: parent._id,
              recipientModel: "Parent",
              recipientRole: "parent",
              sender: teacher?._id || assignment.teacher || null,
              senderModel: "Teacher",
              title: `Assignment Evaluated: ${assignment.title}`,
              message: `${studentName} scored ${submission.marks}/${maxMarks}${gradeLabel} in "${assignment.title}" (${assignment.subject}).${feedbackNote}`,
              type: "assignment",
              channel: "email",
              deliveryStatus: "pending",
              dedupeKey: emailDedupeKey,
              relatedStudent: student._id,
              relatedAssignment: assignment._id,
              institutionCode: String(assignment.institutionCode || "")
                .trim()
                .toUpperCase(),
              priority: "medium",
            });

            await transporter.sendMail({
              from: `"CampusConnect AI" <${fromEmail}>`,
              to: parent.email,
              subject: `CampusConnect AI · Assignment Evaluated: ${studentName} (${assignment.title})`,
              text: [
                `Dear ${parentName},`,
                "",
                `${studentName}'s assignment "${assignment.title}" (${assignment.subject}) has been evaluated.`,
                `Score: ${submission.marks} / ${maxMarks}${gradeLabel}`,
                hasFeedback ? `Feedback: ${submission.teacherRemarks}` : null,
                "",
                "Log in to the CampusConnect AI Parent Portal for complete academic details.",
              ]
                .filter((line) => line !== null)
                .join("\n"),
            });

            await updateDeliveryRecord(reserved._id, {
              deliveryStatus: "sent",
              "deliveryMeta.attempts": 1,
              "deliveryMeta.sentAt": new Date(),
            });
            summary.parentsEmail += 1;
          } catch (emailErr) {
            console.error(
              "Parent assignment evaluation email error:",
              sanitizeErrorMessage(emailErr)
            );
          }
        }
      }
    } else if (prefs.email === false) {
      summary.skippedPreferences += 1;
    }
  }

  return summary;
};

// Existing notification service object
const notificationService = {
  createNotification: async (notificationData) => {
    try {
      return await Notification.create(notificationData);
    } catch (error) {
      console.error("Notification creation error:", sanitizeErrorMessage(error));
      return null;
    }
  },

  sendAbsenceNotification: async (
    parent,
    student,
    absenceDate,
    subject = "Class"
  ) => {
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

  sendPerformanceDeclineNotification: async (
    parent,
    student,
    previous,
    current
  ) => {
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

  sendAnnouncement: async (
    recipients,
    title,
    message,
    type = "announcement"
  ) => {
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

  sendExamScheduleNotifications,
  sendAcademicEventNotifications,

  getExamStartDateTime,
  dispatchDueExamReminders,
  startExamReminderScheduler,
  stopExamReminderScheduler,

  findEligibleTeachersForStudent,
  sendLeaveSubmittedNotifications,
  sendLeaveDecisionNotifications,

  sendAssignmentCreatedNotifications,
  sendAssignmentSubmittedNotification,
  sendAssignmentEvaluatedNotifications,
};

module.exports = notificationService;