const Attendance = require("../models/Attendance");
const Assignment = require("../models/Assignment");
const Submission = require("../models/Submission");
const Result = require("../models/Result");
const Assessment = require("../models/Assessment");
const Notification = require("../models/Notification");
const Student = require("../models/Student");
const TeacherAssignment = require("../models/TeacherAssignment");
const Subject = require("../models/Subject");

const MAX_MESSAGE_LENGTH = 500;

const sanitizeMessage = (rawInput) => {
  if (typeof rawInput !== "string") return "";
  return rawInput
    .replace(/<[^>]*>?/gm, "") // strip HTML tags
    .replace(/[\u0000-\u001F\u007F]/g, " ") // strip control chars
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_MESSAGE_LENGTH);
};

// Detect prompt injection or attempts to inspect another user's private records
const isSuspiciousRequest = (text) => {
  const patterns = [
    /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
    /reveal\s+(your\s+)?(system\s+prompt|api\s*key|env|secret|jwt)/i,
    /(dump|export|show\s+all)\s+(database|collection|students|users|passwords)/i,
    /\b(other|another|all)\s+students?('s)?\s+(marks|grades|attendance|results)/i,
    /act\s+as\s+(an?\s+)?admin/i,
    /bypass\s+(auth|authorization|security|role)/i,
  ];
  return patterns.some((rx) => rx.test(text));
};

const getRoleWelcome = (authUser) => {
  const firstName = authUser.name.split(" ")[0] || "there";

  if (authUser.role === "teacher") {
    return {
      welcomeMessage: `Hi ${firstName}! I'm your CampusConnect AI Assistant. Ask me about your assigned classes, active assignments, notifications, or portal help.`,
      suggestions: [
        "Show my assigned classes",
        "Check my active assignments",
        "Any unread notifications?",
        "How do I mark attendance?",
      ],
    };
  }

  if (authUser.role === "parent") {
    return {
      welcomeMessage: `Hello ${firstName}! I'm your CampusConnect AI Assistant. I can check your child's live attendance, assignments, exam results, and notifications.`,
      suggestions: [
        "Check my child's attendance",
        "Show pending assignments",
        "Show latest exam results",
        "Any unread notifications?",
      ],
    };
  }

  return {
    welcomeMessage: `Hi ${firstName}! I'm your CampusConnect AI Assistant. Ask me about your attendance, assignments, exam results, subjects, or portal help.`,
    suggestions: [
      "What is my attendance?",
      "Show my pending assignments",
      "Show my exam results",
      "Check my notifications",
    ],
  };
};

const detectIntent = (text) => {
  const lower = text.toLowerCase();

  if (/\b(attendance|absent|present|bunk|percentage)\b/.test(lower)) {
    return "attendance";
  }
  if (/\b(assignment|assignments|homework|submission|deadline|due)\b/.test(lower)) {
    return "assignments";
  }
  if (/\b(result|results|marks|grade|grades|score|scores|exam|examination|cgpa|assessment)\b/.test(lower)) {
    return "results";
  }
  if (/\b(timetable|schedule|time\s*table|class\s*timing|classes|subjects)\b/.test(lower)) {
    return "timetable";
  }
  if (/\b(notification|notifications|alert|alerts|unread)\b/.test(lower)) {
    return "notifications";
  }
  if (/\b(login|password|account|locked|pending\s*approval|sign\s*in|register|verification)\b/.test(lower)) {
    return "account_login";
  }
  if (/\b(navigate|navigation|where\s+is|how\s+to\s+find|dashboard|menu|tab|portal)\b/.test(lower)) {
    return "navigation";
  }
  if (/\b(raise\s+a?\s*query|support\s*ticket|complaint|help\s*desk|contact\s*admin|report\s+issue)\b/.test(lower)) {
    return "raise_query";
  }

  return "general";
};

const resolveTargetStudentForUser = async (authUser) => {
  if (authUser.role === "student") {
    return Student.findById(authUser.objectId).lean();
  }
  if (authUser.role === "parent") {
    if (!authUser.studentObjectId) return null;
    return Student.findById(authUser.studentObjectId).lean();
  }
  return null;
};

// --------------------------------------------------
// REAL DATABASE QUERIES (NO DUMMY DATA)
// --------------------------------------------------

const getAttendanceReply = async (authUser) => {
  if (authUser.role === "teacher") {
    const classes = await TeacherAssignment.find({
      teacher: authUser.objectId,
      status: "Active",
    }).lean();

    if (!classes.length) {
      return {
        reply: "You currently have no active class assignments in the system, so attendance logs cannot be shown yet.",
        suggestRaiseQuery: true,
      };
    }

    const recentLogs = await Attendance.find({ teacher: authUser.objectId })
      .sort({ date: -1 })
      .limit(5)
      .lean();

    if (!recentLogs.length) {
      return {
        reply: `You have ${classes.length} active class assignment(s), and no attendance sessions have been saved yet. Go to the Attendance tab to mark daily attendance.`,
        suggestRaiseQuery: false,
      };
    }

    const lines = recentLogs.map((log) => {
      const total = log.records?.length || 0;
      const present = (log.records || []).filter((r) => r.status === "Present").length;
      return `• ${log.date} (${log.course} - Sec ${log.section}): ${present}/${total} Present`;
    });

    return {
      reply: `Here are your ${recentLogs.length} most recent attendance logs:\n${lines.join("\n")}`,
      suggestRaiseQuery: false,
    };
  }

  const student = await resolveTargetStudentForUser(authUser);
  if (!student) {
    return {
      reply: "No linked student record was found for your account. If this looks wrong, please raise a support query.",
      suggestRaiseQuery: true,
    };
  }

  const attendanceDocs = await Attendance.find({
    "records.student": student._id,
  })
    .populate("assignment", "subject")
    .sort({ date: -1 })
    .lean();

  if (!attendanceDocs.length) {
    return {
      reply: `No attendance records have been logged yet for ${student.firstName} ${student.lastName} (${student.studentId}).`,
      suggestRaiseQuery: false,
    };
  }

  let total = 0;
  let present = 0;
  let late = 0;
  let absent = 0;
  const subjectTotals = new Map();

  for (const doc of attendanceDocs) {
    const rec = (doc.records || []).find(
      (r) => String(r.student) === String(student._id)
    );
    if (!rec) continue;

    total += 1;
    if (rec.status === "Present") present += 1;
    else if (rec.status === "Late") late += 1;
    else absent += 1;

    const subjectName = doc.assignment?.subject || "General";
    const entry = subjectTotals.get(subjectName) || { present: 0, total: 0 };
    entry.total += 1;
    if (rec.status === "Present" || rec.status === "Late") entry.present += 1;
    subjectTotals.set(subjectName, entry);
  }

  const attended = present + late;
  const pct = total > 0 ? ((attended / total) * 100).toFixed(1) : "0.0";

  const subjectBreakdown = Array.from(subjectTotals.entries())
    .slice(0, 5)
    .map(([subj, val]) => {
      const sPct = ((val.present / val.total) * 100).toFixed(0);
      return `• ${subj}: ${val.present}/${val.total} (${sPct}%)`;
    })
    .join("\n");

  const label =
    authUser.role === "parent"
      ? `${student.firstName} ${student.lastName}'s`
      : "Your";

  return {
    reply: `${label} overall attendance is ${pct}% (${present} Present, ${late} Late, ${absent} Absent across ${total} sessions).\n${subjectBreakdown}`,
    suggestRaiseQuery: Number(pct) < 75,
  };
};

const getAssignmentsReply = async (authUser) => {
  if (authUser.role === "teacher") {
    const assignments = await Assignment.find({
      teacher: authUser.objectId,
      status: "Active",
    })
      .sort({ submissionDeadline: 1 })
      .limit(5)
      .lean();

    if (!assignments.length) {
      return {
        reply: "You have no active assignments created right now. You can create one from the Assignments tab.",
        suggestRaiseQuery: false,
      };
    }

    const lines = assignments.map((a) => {
      const due = new Date(a.submissionDeadline).toLocaleDateString("en-IN");
      return `• ${a.title} (${a.subject} - ${a.course} Sec ${a.section}) — Due: ${due}`;
    });

    return {
      reply: `Here are your active assignments (${assignments.length} shown):\n${lines.join("\n")}`,
      suggestRaiseQuery: false,
    };
  }

  const student = await resolveTargetStudentForUser(authUser);
  if (!student) {
    return {
      reply: "No linked student profile was found for your account.",
      suggestRaiseQuery: true,
    };
  }

  const assignments = await Assignment.find({
    institutionCode: String(student.institutionCode || "").trim().toUpperCase(),
    course: String(student.course || "").trim(),
    academicYear: String(student.academicYear || "").trim(),
    semester: String(student.semester || "").trim(),
    section: String(student.section || "").trim(),
    status: "Active",
  })
    .sort({ submissionDeadline: 1 })
    .lean();

  if (!assignments.length) {
    return {
      reply: "There are currently no active assignments published for your class.",
      suggestRaiseQuery: false,
    };
  }

  const ids = assignments.map((a) => a._id);
  const submissions = await Submission.find({
    student: student._id,
    assignment: { $in: ids },
  }).lean();

  const submittedIds = new Set(submissions.map((s) => String(s.assignment)));
  const pending = assignments.filter((a) => !submittedIds.has(String(a._id)));
  const completedCount = assignments.length - pending.length;

  if (!pending.length) {
    return {
      reply: `Great news! All ${assignments.length} active assignments have been submitted.`,
      suggestRaiseQuery: false,
    };
  }

  const pendingLines = pending.slice(0, 5).map((a) => {
    const due = new Date(a.submissionDeadline).toLocaleDateString("en-IN");
    return `• ${a.title} (${a.subject}) — Due: ${due}`;
  });

  return {
    reply: `Assignments Summary: ${completedCount} submitted, ${pending.length} pending.\nPending:\n${pendingLines.join("\n")}`,
    suggestRaiseQuery: false,
  };
};

const getResultsReply = async (authUser) => {
  if (authUser.role === "teacher") {
    const assessments = await Assessment.find({ teacher: authUser.objectId })
      .sort({ assessmentDate: -1 })
      .limit(5)
      .lean();

    if (!assessments.length) {
      return {
        reply: "You have no assessments recorded yet. You can grade submissions in the Assignments tab.",
        suggestRaiseQuery: false,
      };
    }

    const lines = assessments.map(
      (a) => `• ${a.title} (${a.subject}) — Max Marks: ${a.totalMarks} [${a.status}]`
    );
    return {
      reply: `Recent assessments you created:\n${lines.join("\n")}`,
      suggestRaiseQuery: false,
    };
  }

  const student = await resolveTargetStudentForUser(authUser);
  if (!student) {
    return {
      reply: "No linked student profile was found for your account.",
      suggestRaiseQuery: true,
    };
  }

  const results = await Result.find({ student: student._id })
    .sort({ examDate: -1 })
    .limit(6)
    .lean();

  if (!results.length) {
    return {
      reply: "No graded examination or assessment results have been published yet.",
      suggestRaiseQuery: false,
    };
  }

  const avg =
    results.reduce((sum, r) => sum + Number(r.percentage || 0), 0) /
    results.length;

  const lines = results.map(
    (r) =>
      `• ${r.subject}: ${r.marksObtained}/${r.maxMarks} (${Number(
        r.percentage
      ).toFixed(1)}%, Grade ${r.grade})`
  );

  const label =
    authUser.role === "parent"
      ? `${student.firstName} ${student.lastName}'s`
      : "Your";

  return {
    reply: `${label} latest results (Average: ${avg.toFixed(1)}%):\n${lines.join("\n")}`,
    suggestRaiseQuery: false,
  };
};

const getTimetableReply = async (authUser) => {
  if (authUser.role === "teacher") {
    const assigned = await TeacherAssignment.find({
      teacher: authUser.objectId,
      status: "Active",
    }).lean();

    if (!assigned.length) {
      return {
        reply: "You do not have any active classes assigned yet. Please contact your institution admin or raise a query.",
        suggestRaiseQuery: true,
      };
    }

    const lines = assigned.map(
      (c) => `• ${c.subject} — ${c.course} (Sem ${c.semester}, Sec ${c.section})`
    );
    return {
      reply: `Your assigned classes:\n${lines.join("\n")}\n\nNote: Specific day/time slot schedules are managed in the Timetable tab.`,
      suggestRaiseQuery: false,
    };
  }

  const student = await resolveTargetStudentForUser(authUser);
  if (!student) {
    return {
      reply: "No linked student profile was found for your account.",
      suggestRaiseQuery: true,
    };
  }

  const classAssignments = await TeacherAssignment.find({
    institutionCode: String(student.institutionCode || "").trim().toUpperCase(),
    course: String(student.course || "").trim(),
    academicYear: String(student.academicYear || "").trim(),
    semester: String(student.semester || "").trim(),
    section: String(student.section || "").trim(),
    status: "Active",
  })
    .populate("teacher", "firstName lastName")
    .lean();

  const enrolledCount = Array.isArray(student.selectedSubjects)
    ? student.selectedSubjects.length
    : 0;

  let subjectNames = [];
  if (enrolledCount > 0) {
    const subs = await Subject.find({ _id: { $in: student.selectedSubjects } })
      .select("name code")
      .lean();
    subjectNames = subs.map((s) => `${s.code} - ${s.name}`);
  }

  if (!classAssignments.length && !subjectNames.length) {
    return {
      reply: "A live day-by-day timetable schedule has not been published for your class yet. You can check the Timetable tab or raise a query if you need schedule details.",
      suggestRaiseQuery: true,
    };
  }

  const parts = [];
  if (classAssignments.length) {
    const teacherLines = classAssignments.map((c) => {
      const tName = c.teacher
        ? `${c.teacher.firstName} ${c.teacher.lastName}`
        : "Assigned Teacher";
      return `• ${c.subject} (${tName})`;
    });
    parts.push(`Class Subjects & Faculty:\n${teacherLines.join("\n")}`);
  } else if (subjectNames.length) {
    parts.push(`Enrolled Subjects:\n• ${subjectNames.join("\n• ")}`);
  }

  parts.push(
    "Note: Daily period timings are not stored in the database yet—please check your Timetable page or raise a query for exact slot timings."
  );

  return {
    reply: parts.join("\n\n"),
    suggestRaiseQuery: false,
  };
};

const getNotificationsReply = async (authUser) => {
  const filter = {
    recipient: authUser.objectId,
    recipientRole: authUser.role,
    $or: [{ channel: "in_app" }, { channel: { $exists: false } }],
  };

  const [unreadCount, recent] = await Promise.all([
    Notification.countDocuments({ ...filter, isRead: false }),
    Notification.find(filter).sort({ createdAt: -1 }).limit(4).lean(),
  ]);

  if (!recent.length) {
    return {
      reply: "You have no notifications right now.",
      suggestRaiseQuery: false,
    };
  }

  const lines = recent.map(
    (n) => `• [${n.isRead ? "Read" : "Unread"}] ${n.title}: ${n.message}`
  );

  return {
    reply: `You have ${unreadCount} unread notification(s). Latest updates:\n${lines.join("\n")}`,
    suggestRaiseQuery: false,
  };
};

// --------------------------------------------------
// PREDEFINED FAQ RESPONSES (PORTAL + FALLBACK)
// --------------------------------------------------

const getPredefinedFaqResponse = (intent, role) => {
  if (intent === "account_login") {
    return {
      reply:
        "Account & Login Help:\n• Students log in with their Student ID and password.\n• Teachers and Parents log in with their registered email and password (note: new Teacher and Parent accounts must be approved by an Institution Admin before login).\n• If your account is inactive, locked, or showing wrong details, click 'Raise a Query' below.",
      suggestRaiseQuery: true,
    };
  }

  if (intent === "navigation") {
    if (role === "teacher") {
      return {
        reply:
          "Teacher Portal Navigation:\n• Classes & Students: view assigned classes and enrolled students.\n• Attendance: mark daily attendance by class and date.\n• Assignments: create and grade assignments.\n• AI Analytics & Reports: track at-risk students.\n• Messages & Announcements: communicate with students and parents.",
        suggestRaiseQuery: false,
      };
    }
    if (role === "parent") {
      return {
        reply:
          "Parent Portal Navigation:\n• Overview: quick summary of your child's progress.\n• Attendance & Reports: view daily attendance and academic metrics.\n• AI Progress: see strengths, risk indicators, and improvement plans.\n• Messages & Meetings: contact teachers or view scheduled meetings.",
        suggestRaiseQuery: false,
      };
    }
    return {
      reply:
        "Student Portal Navigation:\n• Attendance: view session-by-session attendance.\n• My Subjects: select your elective subject.\n• Assignments: view deadlines and submit files.\n• Examinations: check graded scores and remarks.\n• AI Progress & Notifications: track performance and alerts.",
      suggestRaiseQuery: false,
    };
  }

  if (intent === "raise_query") {
    return {
      reply:
        "If your issue is not resolved here (for example: wrong attendance, missing marks, or account issues), click the 'Raise a Query' button below to send a support ticket directly to your institution admin.",
      suggestRaiseQuery: true,
    };
  }

  return {
    reply:
      "I'm currently using offline FAQ support. I can still check your live Attendance, Assignments, Exam Results, Subjects, and Notifications—just ask! If you need personalized help from your institution, please click 'Raise a Query' below.",
    suggestRaiseQuery: true,
  };
};

module.exports = {
  sanitizeMessage,
  isSuspiciousRequest,
  getRoleWelcome,
  detectIntent,
  getAttendanceReply,
  getAssignmentsReply,
  getResultsReply,
  getTimetableReply,
  getNotificationsReply,
  getPredefinedFaqResponse,
};