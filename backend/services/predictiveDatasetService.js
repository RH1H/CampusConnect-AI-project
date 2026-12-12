const Student = require("../models/Student");
const Attendance = require("../models/Attendance");
const Assignment = require("../models/Assignment");
const TeacherAssignment = require("../models/TeacherAssignment");
const Submission = require("../models/Submission");
const Result = require("../models/Result");
const LeaveRequest = require("../models/LeaveRequest");
const StudentRiskAssessment = require("../models/StudentRiskAssessment");

const escapeRegex = (v) => String(v ?? "").trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const exactRegex = (v) => new RegExp(`^${escapeRegex(v)}$`, "i");
const normalizeInst = (v) => String(v ?? "").trim().toUpperCase();

/**
 * Build minimized, de-identified StudentAcademicSnapshot strictly from MongoDB records.
 * Never includes names, emails, DOB, gender, phone numbers, or parent identifiers.
 * Approved LeaveRequest dates convert "Absent" -> "approved_leave" so leaves are never penalized.
 */
const buildStudentMlSnapshot = async (studentId, institutionCodeOverride = "") => {
  const student = await Student.findById(studentId)
    .select("_id institutionCode course academicYear semester section status")
    .lean();
  if (!student) return null;

  const instCode = normalizeInst(institutionCodeOverride || student.institutionCode);
  const instRegex = exactRegex(instCode);

  const [leaves, attendanceDocs, results, assignments, submissions, riskDoc] = await Promise.all([
    LeaveRequest.find({
      student: student._id,
      institutionCode: instRegex,
      status: "Approved",
    })
      .select("startDateKey endDateKey")
      .lean(),
    Attendance.find({
      institutionCode: instRegex,
      "records.student": student._id,
    })
      .populate("assignment", "subject")
      .select("date records assignment")
      .sort({ date: 1 })
      .lean(),
    Result.find({
      student: student._id,
      institutionCode: instRegex,
    })
      .select("subject marksObtained maxMarks percentage examDate createdAt")
      .sort({ examDate: 1, createdAt: 1 })
      .lean(),
    Assignment.find({
      institutionCode: instRegex,
      course: exactRegex(student.course),
      academicYear: exactRegex(student.academicYear),
      semester: exactRegex(student.semester),
      section: exactRegex(student.section),
      status: "Active",
    })
      .select("_id subject maxMarks submissionDeadline")
      .lean(),
    Submission.find({
      student: student._id,
      institutionCode: instRegex,
    })
      .select("assignment submittedAt lateSubmission status marks maxMarks evaluatedAt")
      .lean(),
    StudentRiskAssessment.findOne({ student: student._id })
      .select("riskLevel riskScore")
      .lean(),
  ]);

  const isApprovedLeaveDate = (dateStr) =>
    leaves.some((l) => dateStr >= l.startDateKey && dateStr <= l.endDateKey);

  const studentStr = String(student._id);
  const attendance_records = [];
  for (const doc of attendanceDocs) {
    const rec = (doc.records || []).find((r) => r?.student && String(r.student) === studentStr);
    if (!rec) continue;
    let status = "present";
    if (rec.status === "Late") status = "late";
    else if (rec.status === "Absent") {
      status = isApprovedLeaveDate(doc.date) ? "approved_leave" : "absent";
    }
    attendance_records.push({
      timestamp: new Date(`${doc.date}T12:00:00.000Z`).toISOString(),
      status,
      subject_token: doc.assignment?.subject || null,
    });
  }

  const assessment_records = results.map((r) => ({
    timestamp: new Date(r.examDate || r.createdAt).toISOString(),
    score: Number(r.marksObtained ?? r.percentage ?? 0),
    max_score: Number(r.maxMarks || 100),
    subject_token: r.subject || null,
  }));

  const subByAsg = new Map(submissions.map((s) => [String(s.assignment), s]));
  const assignment_records = assignments.map((a) => {
    const sub = subByAsg.get(String(a._id));
    return {
      due_at: new Date(a.submissionDeadline).toISOString(),
      submitted_at: sub?.submittedAt ? new Date(sub.submittedAt).toISOString() : null,
      score: sub?.marks !== null && sub?.marks !== undefined ? Number(sub.marks) : null,
      max_score: Number(sub?.maxMarks || a.maxMarks || 100),
      subject_token: a.subject || null,
      is_completed: Boolean(sub && (sub.submittedAt || sub.status)),
    };
  });

  // Also include graded submission marks as assessment points if Result wasn't mirrored
  const resultCount = assessment_records.length;
  if (resultCount === 0) {
    for (const a of assignments) {
      const sub = subByAsg.get(String(a._id));
      if (sub && sub.marks !== null && sub.marks !== undefined) {
        assessment_records.push({
          timestamp: new Date(sub.evaluatedAt || sub.submittedAt || a.submissionDeadline).toISOString(),
          score: Number(sub.marks),
          max_score: Number(sub.maxMarks || a.maxMarks || 100),
          subject_token: a.subject || null,
        });
      }
    }
  }

  const normalizedRuleCat =
    riskDoc?.riskLevel === "medium"
      ? "moderate"
      : ["low", "moderate", "high"].includes(riskDoc?.riskLevel)
        ? riskDoc.riskLevel
        : null;

  return {
    student_token: String(student._id),
    institution_token: instCode,
    subject_token: null,
    prior_term_score: null,
    attendance_records,
    assessment_records: assessment_records.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp)),
    assignment_records,
    rule_based_risk_score:
      riskDoc?.riskScore !== undefined && riskDoc?.riskScore !== null
        ? Number((Number(riskDoc.riskScore) * 100).toFixed(2))
        : null,
    rule_based_risk_category: normalizedRuleCat,
  };
};

/**
 * Build strictly chronological training samples for an institution.
 * Every sample has cutoff_at < target_timestamp.
 */
const buildInstitutionTrainingSamples = async (
  institutionCode,
  { forecastHorizonDays = 30, riskScoreThreshold = 50 } = {}
) => {
  const instCode = normalizeInst(institutionCode);
  const students = await Student.find({
    institutionCode: exactRegex(instCode),
    status: "Active",
  })
    .select("_id")
    .lean();

  const samples = [];
  let uniqueStudentsWithPairs = 0;

  for (const st of students) {
    const snap = await buildStudentMlSnapshot(st._id, instCode);
    if (!snap) continue;

    // Sort evaluation events chronologically by timestamp
    const evals = [...snap.assessment_records].sort(
      (a, b) => new Date(a.timestamp) - new Date(b.timestamp)
    );
    const att = [...snap.attendance_records].sort(
      (a, b) => new Date(a.timestamp) - new Date(b.timestamp)
    );

    let studentHadPair = false;
    // Create longitudinal pairs for each prior -> future evaluation with strictly greater date
    for (let i = 0; i < evals.length - 1; i++) {
      const priorDate = new Date(evals[i].timestamp);
      const nextEval = evals[i + 1];
      const nextDate = new Date(nextEval.timestamp);
      if (nextDate <= priorDate) continue;

      // Cutoff placed slightly after prior evaluation and strictly before next evaluation
      const cutoff = new Date(priorDate.getTime() + 1000);
      if (cutoff >= nextDate) continue;

      const nextPct = Math.min(100, Math.max(0, (nextEval.score / nextEval.max_score) * 100));

      // Check attendance percentage strictly in (cutoff, cutoff + horizon]
      const horizonEnd = new Date(cutoff.getTime() + forecastHorizonDays * 86400000);
      const futureAtt = att.filter((a) => {
        const t = new Date(a.timestamp);
        return t > cutoff && t <= horizonEnd && a.status !== "approved_leave";
      });
      const nextAttPct =
        futureAtt.length >= 2
          ? (futureAtt.filter((a) => a.status !== "absent").length / futureAtt.length) * 100
          : null;

      samples.push({
        student_token: snap.student_token,
        institution_token: instCode,
        subject_token: nextEval.subject_token || null,
        cutoff_at: cutoff.toISOString(),
        snapshot: snap,
        target_timestamp: nextDate.toISOString(),
        target_next_score: Number(nextPct.toFixed(2)),
        target_next_attendance_pct: nextAttPct !== null ? Number(nextAttPct.toFixed(2)) : null,
        target_is_at_risk: nextPct < riskScoreThreshold ? 1 : 0,
      });
      studentHadPair = true;
    }

    if (studentHadPair) uniqueStudentsWithPairs += 1;
  }

  return {
    institutionCode: instCode,
    totalActiveStudents: students.length,
    uniqueStudentsWithPairs,
    samples,
  };
};

module.exports = {
  buildStudentMlSnapshot,
  buildInstitutionTrainingSamples,
};