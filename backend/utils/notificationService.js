const nodemailer = require("nodemailer");
const notificationService = require("../services/notificationService");

const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

let cachedTransporter = null;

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

  if (smtpHost) {
    cachedTransporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: emailUser,
        pass: emailPass,
      },
    });
  } else {
    cachedTransporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: emailUser,
        pass: emailPass,
      },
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

const sendSmsAlert = async ({ toMobile, message }) => {
  const clean10Digit = String(toMobile || "").replace(/\D/g, "").slice(-10);

  if (!clean10Digit || clean10Digit.length !== 10) {
    return { sent: false, skipped: true, reason: "Invalid parent mobile number." };
  }

  // Option A: Fast2SMS (India)
  if (process.env.FAST2SMS_API_KEY) {
    const response = await fetch("https://www.fast2sms.com/dev/bulkV2", {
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
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.return === false) {
      throw new Error(data.message || "Fast2SMS request failed.");
    }
    return { sent: true, provider: "Fast2SMS" };
  }

  // Option B: Twilio REST API (no extra npm package needed)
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

    const response = await fetch(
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
    return { sent: true, provider: "Twilio" };
  }

  // Fallback for local testing when no SMS API key is configured
  console.log(`[SMS FALLBACK -> ${clean10Digit}]: ${message}`);
  return { sent: false, simulated: true };
};

const sendEmailAlert = async ({
  toEmail,
  parentName,
  studentName,
  studentId,
  subject,
  course,
  section,
  date,
  remarks,
}) => {
  if (!toEmail) {
    return { sent: false, skipped: true, reason: "Parent email missing." };
  }

  const transporter = getMailTransporter();
  const fromEmail = process.env.SMTP_USER || process.env.EMAIL_USER || "no-reply@campusconnect.ai";

  const plainText = `Dear ${parentName}, your student ${studentName} (${studentId}) is absent to ${subject} (${course} - Section ${section}) today (${date}).${remarks ? ` Remarks: ${remarks}` : ""} - CampusConnect AI`;

  if (!transporter) {
    console.log(`[EMAIL FALLBACK -> ${toEmail}]: ${plainText}`);
    return { sent: false, simulated: true };
  }

  await transporter.sendMail({
    from: `"CampusConnect AI" <${fromEmail}>`,
    to: toEmail,
    subject: `Attendance Alert: ${studentName} is Absent Today (${subject})`,
    text: plainText,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 10px; color: #1e293b;">
        <h2 style="color: #dc2626; margin: 0 0 12px;">CampusConnect AI · Absence Alert</h2>
        <p>Dear <strong>${escapeHtml(parentName)}</strong>,</p>
        <p>
          Your student <strong>${escapeHtml(studentName)}</strong> (${escapeHtml(studentId)})
          was marked <strong style="color: #dc2626;">ABSENT</strong> for the following class today:
        </p>
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px; margin: 16px 0;">
          <p style="margin: 4px 0;"><strong>Subject:</strong> ${escapeHtml(subject)}</p>
          <p style="margin: 4px 0;"><strong>Class:</strong> ${escapeHtml(course)} · Section ${escapeHtml(section)}</p>
          <p style="margin: 4px 0;"><strong>Date:</strong> ${escapeHtml(date)}</p>
          ${remarks ? `<p style="margin: 4px 0;"><strong>Remarks:</strong> ${escapeHtml(remarks)}</p>` : ""}
        </div>
        <p style="font-size: 13px; color: #475569;">
          Please log in to the CampusConnect AI Parent Portal for complete attendance details.
        </p>
      </div>
    `,
  });

  return { sent: true };
};

const sendAbsenceNotifications = async (alerts = []) => {
  let emailsSent = 0;
  let smsSent = 0;
  let simulated = 0;
  let failed = 0;

  await Promise.allSettled(
    alerts.map(async (alert) => {
      const smsText = `CampusConnect AI: Dear ${alert.parentName}, your student ${alert.studentName} (${alert.studentId}) is absent to ${alert.subject} (${alert.course} - Sec ${alert.section}) class today (${alert.date}).`;

      const [emailResult, smsResult] = await Promise.allSettled([
        sendEmailAlert(alert),
        sendSmsAlert({ toMobile: alert.toMobile, message: smsText }),
      ]);

      if (emailResult.status === "fulfilled") {
        if (emailResult.value.sent) emailsSent += 1;
        else if (emailResult.value.simulated) simulated += 1;
      } else {
        failed += 1;
        console.error("Absence email error:", emailResult.reason?.message);
      }

      if (smsResult.status === "fulfilled") {
        if (smsResult.value.sent) smsSent += 1;
        else if (smsResult.value.simulated) simulated += 1;
      } else {
        failed += 1;
        console.error("Absence SMS error:", smsResult.reason?.message);
      }
    })
  );

  return {
    totalAlerts: alerts.length,
    emailsSent,
    smsSent,
    simulated,
    failed,
  };
};

module.exports = {
  sendAbsenceNotifications: notificationService.sendAbsenceNotifications,
  sendEmailAlert: notificationService.sendEmailAlert,
  sendSmsAlert: notificationService.sendSmsAlert,
  resetMailTransporter: notificationService.resetMailTransporter,
  retryFailedNotifications: notificationService.retryFailedNotifications,
};