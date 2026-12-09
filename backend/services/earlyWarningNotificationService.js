const Notification = require("../models/Notification");
const Parent = require("../models/Parent");
const Student = require("../models/Student");
const Teacher = require("../models/Teacher");
const TeacherAssignment = require("../models/TeacherAssignment");
const Subject = require("../models/Subject");

const exactRegex = (value) =>
  new RegExp(
    `^${String(value ?? "")
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
    "i"
  );

const normalizeLower = (value) => String(value ?? "").trim().toLowerCase();

const getIsoWeekKey = (date = new Date()) => {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
};

const createDeduplicatedInAppNotification = async (payload) => {
  try {
    if (payload.dedupeKey) {
      const exists = await Notification.exists({ dedupeKey: payload.dedupeKey });
      if (exists) return { created: false, duplicate: true };
    }
    const doc = await Notification.create({
      channel: "in_app",
      deliveryStatus: "sent",
      ...payload,
    });
    return { created: true, duplicate: false, doc };
  } catch (err) {
    if (err?.code === 11000) {
      return { created: false, duplicate: true };
    }
    console.error("Early warning notification error:", err?.message || "ERROR");
    return { created: false, duplicate: false };
  }
};

const findAssignedTeachersForStudent = async (student) => {
  if (!student?._id || !student.institutionCode) return [];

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

  const selectedSet = new Set(
    (student.selectedSubjects || []).map((id) => String(id?._id || id))
  );
  const teacherIds = new Set();

  for (const asg of assignments) {
    if (!asg.teacher) continue;
    const subj = subjects.find(
      (s) => normalizeLower(s.name) === normalizeLower(asg.subject)
    );
    let matches = false;
    if (subj?.subjectType === "Elective") {
      matches = selectedSet.has(String(subj._id));
    } else if (subj && asg.department) {
      matches =
        selectedSet.has(String(subj._id)) ||
        normalizeLower(student.department) === normalizeLower(asg.department);
    } else if (subj) {
      matches = selectedSet.has(String(subj._id));
    } else if (asg.department) {
      matches =
        normalizeLower(student.department) === normalizeLower(asg.department);
    } else {
      matches = true;
    }
    if (matches) teacherIds.add(String(asg.teacher));
  }

  if (!teacherIds.size) return [];

  return Teacher.find({
    _id: { $in: Array.from(teacherIds) },
    institutionCode: exactRegex(student.institutionCode),
    status: "Active",
  })
    .select("_id firstName lastName")
    .lean();
};

const findVerifiedParentsForStudent = async (student) => {
  if (!student?._id || !student.institutionCode) return [];
  return Parent.find({
    student: student._id,
    institutionCode: exactRegex(student.institutionCode),
    status: "Active",
  })
    .select("_id firstName lastName notificationPreferences")
    .lean();
};

/**
 * Dispatch deduplicated early warning alerts based on risk evaluation and thresholds.
 */
const dispatchEarlyWarningNotifications = async ({
  analytics,
  riskAssessment,
  previousRiskLevel = null,
  settings,
}) => {
  const summary = { sent: 0, skippedDuplicates: 0 };
  if (!analytics?.studentInfo?._id || !riskAssessment) {
    return summary;
  }
  if (riskAssessment.riskLevel === "insufficient_data") {
    return summary;
  }

  const studentDoc = await Student.findById(analytics.studentInfo._id)
    .select(
      "_id studentId firstName lastName institutionCode course department academicYear semester section selectedSubjects"
    )
    .lean();
  if (!studentDoc) return summary;

  const studentName = `${studentDoc.firstName} ${studentDoc.lastName}`.trim();
  const weekKey = getIsoWeekKey();
  const rules = settings?.earlyWarningRules || {};
  const attThreshold = settings?.attendanceThresholds?.moderateRiskMin ?? 75;
  const missedThreshold = rules.repeatedMissedAssignmentsThreshold ?? 2;
  const declineThreshold = rules.performanceDeclineDelta ?? 15;

  const triggers = [];

  if (
    analytics.attendance.hasData &&
    analytics.attendance.effectivePercentage < attThreshold
  ) {
    triggers.push({
      key: `att_low_${attThreshold}`,
      title: "Attendance Support Alert",
      studentMessage: `Your attendance is currently ${analytics.attendance.effectivePercentage}%, below the ${attThreshold}% target. Reach out to your faculty if you need assistance.`,
      staffMessage: `${studentName} (${studentDoc.studentId}) has attendance at ${analytics.attendance.effectivePercentage}% (below ${attThreshold}%).`,
      priority: "high",
    });
  }

  if (
    analytics.assignments.hasData &&
    analytics.assignments.overduePending >= missedThreshold
  ) {
    triggers.push({
      key: `missed_asg_${analytics.assignments.overduePending}`,
      title: "Pending Assignments Reminder",
      studentMessage: `You have ${analytics.assignments.overduePending} overdue assignment(s). Please prioritize completing them or contact your teacher for guidance.`,
      staffMessage: `${studentName} (${studentDoc.studentId}) has ${analytics.assignments.overduePending} overdue pending assignment(s).`,
      priority: "medium",
    });
  }

  if (
    analytics.academics.hasData &&
    analytics.academics.improvementTrend === "declining" &&
    Math.abs(analytics.academics.improvementDelta) >= declineThreshold
  ) {
    triggers.push({
      key: `perf_decline_${Math.round(Math.abs(analytics.academics.improvementDelta))}`,
      title: "Academic Progress Check-In",
      studentMessage: `Your recent assessment scores dipped by ${Math.abs(
        analytics.academics.improvementDelta
      )}%. Review your AI Progress study plan for targeted support.`,
      staffMessage: `${studentName} (${studentDoc.studentId}) showed a score decline of ${Math.abs(
        analytics.academics.improvementDelta
      )} percentage points.`,
      priority: "high",
    });
  }

  const rank = { insufficient_data: 0, low: 1, moderate: 2, medium: 2, high: 3 };
  if (
    previousRiskLevel &&
    (rank[riskAssessment.riskLevel] || 0) > (rank[previousRiskLevel] || 0) &&
    ["moderate", "high"].includes(riskAssessment.riskLevel)
  ) {
    triggers.push({
      key: `risk_escalated_${riskAssessment.riskLevel}`,
      title: "Academic Support Recommendation",
      studentMessage:
        "New study support recommendations are available in your AI Progress dashboard to help strengthen your coursework.",
      staffMessage: `${studentName} (${studentDoc.studentId}) entered the ${riskAssessment.riskLevel.toUpperCase()} support tier.`,
      priority: riskAssessment.riskLevel === "high" ? "high" : "medium",
    });
  }

  if (triggers.length === 0) {
    return summary;
  }

  const [teachers, parents] = await Promise.all([
    findAssignedTeachersForStudent(studentDoc),
    findVerifiedParentsForStudent(studentDoc),
  ]);

  for (const trig of triggers) {
    const stuRes = await createDeduplicatedInAppNotification({
      recipient: studentDoc._id,
      recipientModel: "Student",
      recipientRole: "student",
      senderModel: "System",
      title: trig.title,
      message: trig.studentMessage,
      type: "early_warning",
      dedupeKey: `ew:${trig.key}:${weekKey}:Student:${studentDoc._id}`,
      relatedStudent: studentDoc._id,
      link: "/student/dashboard/ai-progress",
      institutionCode: studentDoc.institutionCode,
      priority: trig.priority,
    });
    if (stuRes.created) summary.sent += 1;
    if (stuRes.duplicate) summary.skippedDuplicates += 1;

    for (const teacher of teachers) {
      const tRes = await createDeduplicatedInAppNotification({
        recipient: teacher._id,
        recipientModel: "Teacher",
        recipientRole: "teacher",
        senderModel: "System",
        title: `Early Warning: ${trig.title}`,
        message: trig.staffMessage,
        type: "early_warning",
        dedupeKey: `ew:${trig.key}:${weekKey}:Teacher:${teacher._id}:${studentDoc._id}`,
        relatedStudent: studentDoc._id,
        link: "/teacher/dashboard/ai-analytics",
        institutionCode: studentDoc.institutionCode,
        priority: trig.priority,
      });
      if (tRes.created) summary.sent += 1;
      if (tRes.duplicate) summary.skippedDuplicates += 1;
    }

    for (const parent of parents) {
      if (parent.notificationPreferences?.inApp === false) continue;
      const pRes = await createDeduplicatedInAppNotification({
        recipient: parent._id,
        recipientModel: "Parent",
        recipientRole: "parent",
        senderModel: "System",
        title: `Child Support Alert: ${trig.title}`,
        message: trig.staffMessage,
        type: "early_warning",
        dedupeKey: `ew:${trig.key}:${weekKey}:Parent:${parent._id}`,
        relatedStudent: studentDoc._id,
        link: "/parent/dashboard/ai-progress",
        institutionCode: studentDoc.institutionCode,
        priority: trig.priority,
      });
      if (pRes.created) summary.sent += 1;
      if (pRes.duplicate) summary.skippedDuplicates += 1;
    }
  }

  return summary;
};

/**
 * Notify student & verified parents when a teacher creates an academic intervention.
 */
const dispatchInterventionCreatedNotifications = async ({
  intervention,
  student,
  teacher,
}) => {
  if (!intervention?._id || !student?._id) return { sent: 0 };

  let sent = 0;
  const teacherName =
    `${teacher?.firstName || ""} ${teacher?.lastName || ""}`.trim() || "Faculty";
  const studentName = `${student.firstName || ""} ${student.lastName || ""}`.trim();

  const stuRes = await createDeduplicatedInAppNotification({
    recipient: student._id,
    recipientModel: "Student",
    recipientRole: "student",
    sender: teacher?._id || null,
    senderModel: teacher?._id ? "Teacher" : "System",
    title: "New Academic Support Plan",
    message: `${teacherName} created a supportive academic plan for ${
      intervention.subjectName || "your coursework"
    }: ${intervention.identifiedConcern}`,
    type: "intervention",
    dedupeKey: `intervention_created:${intervention._id}:Student:${student._id}`,
    relatedStudent: student._id,
    relatedIntervention: intervention._id,
    link: "/student/dashboard/ai-progress",
    institutionCode: intervention.institutionCode,
    priority: "medium",
  });
  if (stuRes.created) sent += 1;

  const parents = await findVerifiedParentsForStudent(student);
  for (const parent of parents) {
    if (parent.notificationPreferences?.inApp === false) continue;
    const pRes = await createDeduplicatedInAppNotification({
      recipient: parent._id,
      recipientModel: "Parent",
      recipientRole: "parent",
      sender: teacher?._id || null,
      senderModel: teacher?._id ? "Teacher" : "System",
      title: "Academic Support Plan Created",
      message: `${teacherName} created an academic support plan for ${studentName} (${
        intervention.subjectName || "General"
      }): ${intervention.identifiedConcern}`,
      type: "intervention",
      dedupeKey: `intervention_created:${intervention._id}:Parent:${parent._id}`,
      relatedStudent: student._id,
      relatedIntervention: intervention._id,
      link: "/parent/dashboard/ai-progress",
      institutionCode: intervention.institutionCode,
      priority: "medium",
    });
    if (pRes.created) sent += 1;
  }

  return { sent };
};

/**
 * Notify teacher when an open/in-progress intervention follow-up date is due or overdue.
 */
const dispatchDueInterventionFollowUps = async (interventions = []) => {
  const now = new Date();
  const todayKey = now.toISOString().slice(0, 10);
  let sent = 0;

  for (const item of interventions) {
    if (
      !item.followUpDate ||
      !["Open", "In Progress"].includes(item.status) ||
      new Date(item.followUpDate) > now
    ) {
      continue;
    }

    const res = await createDeduplicatedInAppNotification({
      recipient: item.teacher,
      recipientModel: "Teacher",
      recipientRole: "teacher",
      senderModel: "System",
      title: "Intervention Follow-Up Due",
      message: `Follow-up scheduled for ${item.studentId} (${
        item.subjectName || "Academic Support"
      }) is due. Review progress and update status.`,
      type: "intervention",
      dedupeKey: `intervention_followup:${item._id}:${todayKey}:Teacher:${item.teacher}`,
      relatedStudent: item.student,
      relatedIntervention: item._id,
      link: "/teacher/dashboard/ai-analytics",
      institutionCode: item.institutionCode,
      priority: "medium",
    });
    if (res.created) sent += 1;
  }

  return { sent };
};

module.exports = {
  dispatchEarlyWarningNotifications,
  dispatchInterventionCreatedNotifications,
  dispatchDueInterventionFollowUps,
};