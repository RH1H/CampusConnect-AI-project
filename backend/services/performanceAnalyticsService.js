const mongoose = require("mongoose");
const Student = require("../models/Student");
const Attendance = require("../models/Attendance");
const Assignment = require("../models/Assignment");
const Submission = require("../models/Submission");
const Result = require("../models/Result");
const Assessment = require("../models/Assessment");
const Subject = require("../models/Subject");
const TeacherAssignment = require("../models/TeacherAssignment");
const LeaveRequest = require("../models/LeaveRequest");

const escapeRegex = (value) =>
  String(value ?? "").trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const exactRegex = (value) => new RegExp(`^${escapeRegex(value)}$`, "i");

const normalizeLower = (value) => String(value ?? "").trim().toLowerCase();

const round2 = (num) => Number((Number(num) || 0).toFixed(2));

const getMonthKey = (dateInput) => {
  if (!dateInput) return "";
  if (typeof dateInput === "string" && /^\d{4}-\d{2}-\d{2}/.test(dateInput)) {
    return dateInput.slice(0, 7);
  }
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 7);
};

const getWeekStartKey = (dateInput) => {
  if (!dateInput) return "";
  const d =
    typeof dateInput === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)
      ? new Date(`${dateInput}T00:00:00.000Z`)
      : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return "";
  const day = d.getUTCDay();
  const diff = d.getUTCDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), diff));
  return monday.toISOString().slice(0, 10);
};

/**
 * Resolve all active student ObjectIds assigned to a teacher via TeacherAssignment + Subject rules.
 */
const getAssignedStudentScopeForTeacher = async (teacher) => {
  if (!teacher?._id || !teacher.institutionCode) {
    return {
      studentIds: [],
      subjectNamesByStudentId: new Map(),
      assignments: [],
    };
  }

  const instRegex = exactRegex(teacher.institutionCode);
  const assignments = await TeacherAssignment.find({
    teacher: teacher._id,
    institutionCode: instRegex,
    status: "Active",
  }).lean();

  if (!assignments.length) {
    return {
      studentIds: [],
      subjectNamesByStudentId: new Map(),
      assignments: [],
    };
  }

  const groups = [];
  for (const assignment of assignments) {
    const subjects = await Subject.find({
      institutionCode: instRegex,
      course: exactRegex(assignment.course),
      academicYear: exactRegex(assignment.academicYear),
      semester: exactRegex(assignment.semester),
      status: "Active",
    })
      .select("_id name code subjectType")
      .lean();

    const matchingSubjects = subjects.filter(
      (s) => normalizeLower(s.name) === normalizeLower(assignment.subject)
    );
    const subjectIds = matchingSubjects.map((s) => s._id);
    const isElective = matchingSubjects.some((s) => s.subjectType === "Elective");

    groups.push({
      assignment,
      subjectIds,
      isElective,
      subjectCode: matchingSubjects[0]?.code || "",
    });
  }

  const studentConditions = groups.map((g) => {
    const base = {
      course: exactRegex(g.assignment.course),
      academicYear: exactRegex(g.assignment.academicYear),
      semester: exactRegex(g.assignment.semester),
      section: exactRegex(g.assignment.section),
    };

    if (g.isElective && g.subjectIds.length > 0) {
      return { ...base, selectedSubjects: { $in: g.subjectIds } };
    }
    if (g.subjectIds.length > 0 && g.assignment.department) {
      return {
        ...base,
        $or: [
          { selectedSubjects: { $in: g.subjectIds } },
          { department: exactRegex(g.assignment.department) },
        ],
      };
    }
    if (g.subjectIds.length > 0) {
      return { ...base, selectedSubjects: { $in: g.subjectIds } };
    }
    if (g.assignment.department) {
      return { ...base, department: exactRegex(g.assignment.department) };
    }
    return base;
  });

  const students = await Student.find({
    institutionCode: instRegex,
    status: "Active",
    $or: studentConditions,
  })
    .select(
      "_id studentId firstName lastName course department academicYear semester section selectedSubjects"
    )
    .lean();

  const subjectNamesByStudentId = new Map();
  const eligibleStudentIds = [];

  for (const st of students) {
    const selectedSet = new Set((st.selectedSubjects || []).map((id) => String(id)));
    const matchedSubjects = [];

    for (const g of groups) {
      const sameCohort =
        normalizeLower(st.course) === normalizeLower(g.assignment.course) &&
        normalizeLower(st.academicYear) === normalizeLower(g.assignment.academicYear) &&
        normalizeLower(st.semester) === normalizeLower(g.assignment.semester) &&
        normalizeLower(st.section) === normalizeLower(g.assignment.section);

      if (!sameCohort) continue;

      const bySubject = g.subjectIds.some((id) => selectedSet.has(String(id)));
      const byDept =
        !g.isElective &&
        g.assignment.department &&
        normalizeLower(st.department) === normalizeLower(g.assignment.department);

      if (bySubject || byDept || (g.subjectIds.length === 0 && !g.assignment.department)) {
        matchedSubjects.push(g.assignment.subject);
      }
    }

    if (matchedSubjects.length > 0) {
      eligibleStudentIds.push(st._id);
      subjectNamesByStudentId.set(
        String(st._id),
        Array.from(new Set(matchedSubjects))
      );
    }
  }

  return {
    studentIds: eligibleStudentIds,
    subjectNamesByStudentId,
    assignments,
  };
};

/**
 * Retrieve complete, real MongoDB analytics for a single student.
 * Never invents artificial marks, attendance, or assignment records,
 * and never treats unevaluated assignments as zero marks.
 */
const getStudentFullAnalytics = async (
  studentId,
  { startDate = "", endDate = "", subjectFilter = "", considerApprovedLeave = true } = {}
) => {
  if (!studentId || !mongoose.Types.ObjectId.isValid(studentId)) {
    return null;
  }

  const student = await Student.findById(studentId)
    .populate("selectedSubjects", "name code subjectType credits")
    .lean();

  if (!student) {
    return null;
  }

  const instRegex = exactRegex(student.institutionCode);
  const startDateKey = startDate ? String(startDate).slice(0, 10) : "";
  const endDateKey = endDate ? String(endDate).slice(0, 10) : "";

  // 1. Leaves (Approved & Pending)
  const leaveFilter = {
    student: student._id,
    institutionCode: instRegex,
    status: { $in: ["Approved", "Pending"] },
  };
  const leaves = await LeaveRequest.find(leaveFilter)
    .select(
      "leaveId leaveType startDateKey endDateKey totalDays status reason createdAt"
    )
    .sort({ startDateKey: -1 })
    .lean();

  const approvedLeaves = leaves.filter((l) => l.status === "Approved");
  const pendingLeaves = leaves.filter((l) => l.status === "Pending");
  const approvedLeaveDays = approvedLeaves.reduce(
    (sum, l) => sum + Number(l.totalDays || 0),
    0
  );

  const isDateCoveredByApprovedLeave = (isoDate) =>
    approvedLeaves.some(
      (l) => isoDate >= l.startDateKey && isoDate <= l.endDateKey
    );

  // 2. Attendance (overall, subject-wise, weekly & monthly trends)
  const attendanceQuery = {
    institutionCode: instRegex,
    "records.student": student._id,
  };
  if (startDateKey || endDateKey) {
    attendanceQuery.date = {};
    if (startDateKey) attendanceQuery.date.$gte = startDateKey;
    if (endDateKey) attendanceQuery.date.$lte = endDateKey;
  }

  const attendanceDocs = await Attendance.find(attendanceQuery)
    .populate("assignment", "subject course semester section")
    .sort({ date: 1 })
    .lean();

  const targetIdStr = String(student._id);
  let totalSessions = 0;
  let presentCount = 0;
  let lateCount = 0;
  let absentCount = 0;
  let excusedAbsentByApprovedLeave = 0;

  const subjectAttMap = new Map();
  const monthlyAttMap = new Map();
  const weeklyAttMap = new Map();

  for (const doc of attendanceDocs) {
    const subjectName = doc.assignment?.subject || "General";
    if (
      subjectFilter &&
      normalizeLower(subjectName) !== normalizeLower(subjectFilter)
    ) {
      continue;
    }

    const rec = (doc.records || []).find(
      (r) => r?.student && String(r.student) === targetIdStr
    );
    if (!rec) continue;

    totalSessions += 1;
    const isApprovedLeave =
      rec.status === "Absent" && isDateCoveredByApprovedLeave(doc.date);

    if (rec.status === "Present") presentCount += 1;
    else if (rec.status === "Late") lateCount += 1;
    else {
      absentCount += 1;
      if (isApprovedLeave) excusedAbsentByApprovedLeave += 1;
    }

    const sEntry = subjectAttMap.get(subjectName) || {
      subject: subjectName,
      totalSessions: 0,
      present: 0,
      late: 0,
      absent: 0,
      excusedAbsent: 0,
    };
    sEntry.totalSessions += 1;
    if (rec.status === "Present") sEntry.present += 1;
    else if (rec.status === "Late") sEntry.late += 1;
    else {
      sEntry.absent += 1;
      if (isApprovedLeave) sEntry.excusedAbsent += 1;
    }
    subjectAttMap.set(subjectName, sEntry);

    const mKey = getMonthKey(doc.date);
    if (mKey) {
      const mEntry = monthlyAttMap.get(mKey) || {
        period: mKey,
        totalSessions: 0,
        attended: 0,
        excused: 0,
      };
      mEntry.totalSessions += 1;
      if (rec.status === "Present" || rec.status === "Late") mEntry.attended += 1;
      if (isApprovedLeave) mEntry.excused += 1;
      monthlyAttMap.set(mKey, mEntry);
    }

    const wKey = getWeekStartKey(doc.date);
    if (wKey) {
      const wEntry = weeklyAttMap.get(wKey) || {
        period: wKey,
        totalSessions: 0,
        attended: 0,
        excused: 0,
      };
      wEntry.totalSessions += 1;
      if (rec.status === "Present" || rec.status === "Late") wEntry.attended += 1;
      if (isApprovedLeave) wEntry.excused += 1;
      weeklyAttMap.set(wKey, wEntry);
    }
  }

  const rawAttendancePercentage =
    totalSessions > 0
      ? round2(((presentCount + lateCount) / totalSessions) * 100)
      : 0;
  const effectiveAttendancePercentage =
    totalSessions > 0
      ? round2(
          ((presentCount +
            lateCount +
            (considerApprovedLeave ? excusedAbsentByApprovedLeave : 0)) /
            totalSessions) *
            100
        )
      : 0;

  const subjectWiseAttendance = Array.from(subjectAttMap.values()).map((s) => ({
    ...s,
    rawPercentage:
      s.totalSessions > 0 ? round2(((s.present + s.late) / s.totalSessions) * 100) : 0,
    percentage:
      s.totalSessions > 0
        ? round2(
            ((s.present +
              s.late +
              (considerApprovedLeave ? s.excusedAbsent : 0)) /
              s.totalSessions) *
              100
          )
        : 0,
  }));

  const monthlyAttendanceTrend = Array.from(monthlyAttMap.values())
    .sort((a, b) => a.period.localeCompare(b.period))
    .map((m) => ({
      period: m.period,
      totalSessions: m.totalSessions,
      attendancePercentage:
        m.totalSessions > 0
          ? round2(
              ((m.attended + (considerApprovedLeave ? m.excused : 0)) /
                m.totalSessions) *
                100
            )
          : 0,
      rawPercentage:
        m.totalSessions > 0 ? round2((m.attended / m.totalSessions) * 100) : 0,
    }));

  const weeklyAttendanceTrend = Array.from(weeklyAttMap.values())
    .sort((a, b) => a.period.localeCompare(b.period))
    .slice(-12)
    .map((w) => ({
      period: w.period,
      totalSessions: w.totalSessions,
      attendancePercentage:
        w.totalSessions > 0
          ? round2(
              ((w.attended + (considerApprovedLeave ? w.excused : 0)) /
                w.totalSessions) *
                100
            )
          : 0,
    }));

  // 3. Assignments & Submissions (subject-enrollment aware, never treating unevaluated as 0)
  const assignmentQuery = {
    institutionCode: instRegex,
    course: exactRegex(student.course),
    academicYear: exactRegex(student.academicYear),
    semester: exactRegex(student.semester),
    section: exactRegex(student.section),
    status: "Active",
  };
  if (subjectFilter) {
    assignmentQuery.subject = exactRegex(subjectFilter);
  }

  const [rawEligibleAssignments, offeredSubjects] = await Promise.all([
    Assignment.find(assignmentQuery)
      .select("title subject department maxMarks submissionDeadline createdAt")
      .sort({ submissionDeadline: 1 })
      .lean(),
    Subject.find({
      institutionCode: instRegex,
      course: exactRegex(student.course),
      academicYear: exactRegex(student.academicYear),
      semester: exactRegex(student.semester),
      status: "Active",
    })
      .select("_id name subjectType")
      .lean(),
  ]);

  const selectedSubjectIdSet = new Set(
    (student.selectedSubjects || []).map((s) => String(s?._id || s))
  );

  const eligibleAssignments = rawEligibleAssignments.filter((asg) => {
    const matchingSubjects = offeredSubjects.filter(
      (subj) => normalizeLower(subj.name) === normalizeLower(asg.subject)
    );
    if (!matchingSubjects.length) {
      return (
        !asg.department ||
        normalizeLower(asg.department) === normalizeLower(student.department)
      );
    }
    const isElective = matchingSubjects.some(
      (subj) => subj.subjectType === "Elective"
    );
    const enrolled = matchingSubjects.some((subj) =>
      selectedSubjectIdSet.has(String(subj._id))
    );
    if (isElective) return enrolled;
    return (
      enrolled ||
      selectedSubjectIdSet.size === 0 ||
      normalizeLower(asg.department) === normalizeLower(student.department)
    );
  });

  const eligibleAssignmentIds = eligibleAssignments.map((a) => a._id);
  const assignmentIdSet = new Set(eligibleAssignmentIds.map((id) => String(id)));

  const submissions = eligibleAssignmentIds.length
    ? await Submission.find({
        student: student._id,
        assignment: { $in: eligibleAssignmentIds },
      })
        .populate("assignment", "title subject maxMarks submissionDeadline")
        .sort({ submittedAt: -1 })
        .lean()
    : [];

  const submissionMap = new Map();
  for (const sub of submissions) {
    const aId = String(sub.assignment?._id || sub.assignment || "");
    if (aId) submissionMap.set(aId, sub);
  }

  const now = new Date();
  let submittedCount = 0;
  let evaluatedCount = 0;
  let lateSubmissionsCount = 0;
  let overduePendingCount = 0;
  const pendingAssignmentList = [];
  const assignmentGrades = [];
  const subjectAssignmentMap = new Map();

  for (const asg of eligibleAssignments) {
    const aId = String(asg._id);
    const sub = submissionMap.get(aId);
    const deadline = asg.submissionDeadline ? new Date(asg.submissionDeadline) : null;

    const sAsg = subjectAssignmentMap.get(asg.subject) || {
      subject: asg.subject,
      total: 0,
      submitted: 0,
      evaluated: 0,
      late: 0,
      pending: 0,
      missing: 0,
      gradedPercentages: [],
    };
    sAsg.total += 1;

    if (sub && (sub.submittedAt || sub.submittedFile || sub.status)) {
      submittedCount += 1;
      sAsg.submitted += 1;
      const isLate = Boolean(
        sub.lateSubmission ||
          sub.status === "Late" ||
          (deadline && sub.submittedAt && new Date(sub.submittedAt) > deadline)
      );
      if (isLate) {
        lateSubmissionsCount += 1;
        sAsg.late += 1;
      }
      if (
        sub.marks !== null &&
        sub.marks !== undefined &&
        Number.isFinite(Number(sub.marks))
      ) {
        evaluatedCount += 1;
        sAsg.evaluated += 1;
        const maxM = Number(asg.maxMarks || sub.maxMarks || 100);
        const pct = maxM > 0 ? round2((Number(sub.marks) / maxM) * 100) : 0;
        assignmentGrades.push({
          assignmentId: asg._id,
          title: asg.title,
          subject: asg.subject,
          marks: Number(sub.marks),
          maxMarks: maxM,
          percentage: pct,
          grade: sub.grade || "",
          submittedAt: sub.submittedAt,
          evaluatedAt: sub.evaluatedAt || sub.updatedAt || null,
        });
        sAsg.gradedPercentages.push(pct);
      }
    } else {
      sAsg.pending += 1;
      const isOverdue = Boolean(deadline && deadline < now);
      if (isOverdue) {
        overduePendingCount += 1;
        sAsg.missing += 1;
      }
      pendingAssignmentList.push({
        _id: asg._id,
        title: asg.title,
        subject: asg.subject,
        submissionDeadline: asg.submissionDeadline,
        maxMarks: asg.maxMarks,
        isOverdue,
      });
    }

    subjectAssignmentMap.set(asg.subject, sAsg);
  }

  const totalAssignments = eligibleAssignments.length;
  const pendingAssignmentsCount = Math.max(0, totalAssignments - submittedCount);
  const assignmentCompletionRate =
    totalAssignments > 0 ? round2((submittedCount / totalAssignments) * 100) : 0;
  const averageAssignmentGrade =
    assignmentGrades.length > 0
      ? round2(
          assignmentGrades.reduce((sum, g) => sum + g.percentage, 0) /
            assignmentGrades.length
        )
      : 0;

  // 4. Examination / Assessment Marks (Result model)
  const resultQuery = {
    student: student._id,
    institutionCode: instRegex,
  };
  if (subjectFilter) {
    resultQuery.subject = exactRegex(subjectFilter);
  }
  if (startDateKey || endDateKey) {
    resultQuery.examDate = {};
    if (startDateKey) resultQuery.examDate.$gte = new Date(`${startDateKey}T00:00:00.000Z`);
    if (endDateKey) resultQuery.examDate.$lte = new Date(`${endDateKey}T23:59:59.999Z`);
  }

  const results = await Result.find(resultQuery)
    .sort({ examDate: 1, createdAt: 1 })
    .lean();

  const assessmentIds = results.map((r) => r.assessment).filter(Boolean);
  const standaloneAssessments = assessmentIds.length
    ? await Assessment.find({ _id: { $in: assessmentIds } })
        .select("_id title assessmentType")
        .lean()
    : [];
  const standaloneAssessmentMap = new Map(
    standaloneAssessments.map((a) => [String(a._id), a])
  );

  const examResults = [];
  const assignmentDerivedResults = [];
  const subjectMarksMap = new Map();
  const performanceTimeline = [];

  for (const r of results) {
    const aIdStr = String(r.assessment || "");
    const assessmentDoc = standaloneAssessmentMap.get(aIdStr);
    const isAssignmentDerived = !assessmentDoc && assignmentIdSet.has(aIdStr);

    const formatted = {
      _id: r._id,
      subject: r.subject,
      title:
        assessmentDoc?.title ||
        (isAssignmentDerived ? "Graded Assignment" : "Assessment"),
      assessmentType:
        assessmentDoc?.assessmentType ||
        (isAssignmentDerived ? "Assignment" : "Exam"),
      marksObtained: r.marksObtained,
      maxMarks: r.maxMarks,
      percentage: round2(r.percentage),
      grade: r.grade,
      examDate: r.examDate,
      remarks: r.remarks || "",
    };

    if (isAssignmentDerived) {
      assignmentDerivedResults.push(formatted);
    } else {
      examResults.push(formatted);
    }

    const subjEntry = subjectMarksMap.get(r.subject) || {
      subject: r.subject,
      percentages: [],
      grades: {},
      evaluations: [],
    };
    subjEntry.percentages.push(Number(r.percentage || 0));
    subjEntry.grades[r.grade || "N/A"] =
      (subjEntry.grades[r.grade || "N/A"] || 0) + 1;
    subjEntry.evaluations.push(formatted);
    subjectMarksMap.set(r.subject, subjEntry);

    performanceTimeline.push({
      date: r.examDate ? new Date(r.examDate).toISOString().slice(0, 10) : "",
      period: getMonthKey(r.examDate),
      subject: r.subject,
      title: formatted.title,
      percentage: formatted.percentage,
    });
  }

  const allEvalPercentages =
    results.length > 0
      ? results.map((r) => Number(r.percentage || 0))
      : assignmentGrades.map((g) => g.percentage);
  const avgAcademicPercentage =
    allEvalPercentages.length > 0
      ? round2(
          allEvalPercentages.reduce((sum, p) => sum + p, 0) /
            allEvalPercentages.length
        )
      : 0;

  let improvementTrend = "insufficient_data";
  let improvementDelta = 0;
  if (allEvalPercentages.length >= 2) {
    const mid = Math.floor(allEvalPercentages.length / 2);
    const earlier = allEvalPercentages.slice(0, mid);
    const recent = allEvalPercentages.slice(mid);
    const earlierAvg = earlier.reduce((s, v) => s + v, 0) / earlier.length;
    const recentAvg = recent.reduce((s, v) => s + v, 0) / recent.length;
    improvementDelta = round2(recentAvg - earlierAvg);
    if (improvementDelta >= 5) improvementTrend = "improving";
    else if (improvementDelta <= -5) improvementTrend = "declining";
    else improvementTrend = "stable";
  }

  // Subject-wise combined academic performance
  const allSubjectNames = new Set([
    ...Array.from(subjectAttMap.keys()),
    ...Array.from(subjectMarksMap.keys()),
    ...Array.from(subjectAssignmentMap.keys()),
    ...(student.selectedSubjects || []).map((s) => s.name).filter(Boolean),
  ]);

  const subjectWisePerformance = Array.from(allSubjectNames)
    .filter(
      (name) =>
        !subjectFilter || normalizeLower(name) === normalizeLower(subjectFilter)
    )
    .map((subjName) => {
      const att = subjectWiseAttendance.find((a) => a.subject === subjName);
      const marks = subjectMarksMap.get(subjName);
      const asg = subjectAssignmentMap.get(subjName);

      const subjAssignmentMarksAvg =
        asg && asg.gradedPercentages.length > 0
          ? round2(
              asg.gradedPercentages.reduce((s, v) => s + v, 0) /
                asg.gradedPercentages.length
            )
          : null;

      const avgMarks =
        marks && marks.percentages.length > 0
          ? round2(
              marks.percentages.reduce((s, v) => s + v, 0) /
                marks.percentages.length
            )
          : subjAssignmentMarksAvg;

      let subjTrend = "insufficient_data";
      const trendSeries =
        marks && marks.percentages.length >= 2
          ? marks.percentages
          : asg && asg.gradedPercentages.length >= 2
            ? asg.gradedPercentages
            : null;
      if (trendSeries) {
        const first = trendSeries[0];
        const last = trendSeries[trendSeries.length - 1];
        if (last - first >= 5) subjTrend = "improving";
        else if (last - first <= -5) subjTrend = "declining";
        else subjTrend = "stable";
      }

      return {
        subject: subjName,
        attendancePercentage: att ? att.percentage : null,
        rawAttendancePercentage: att ? att.rawPercentage : null,
        totalSessions: att ? att.totalSessions : 0,
        averageMarksPercentage: avgMarks,
        evaluationCount: marks
          ? marks.percentages.length
          : asg?.evaluated || 0,
        trend: subjTrend,
        assignmentsTotal: asg ? asg.total : 0,
        assignmentsSubmitted: asg ? asg.submitted : 0,
        assignmentsEvaluated: asg ? asg.evaluated : 0,
        assignmentsPending: asg ? asg.pending : 0,
        assignmentsMissing: asg ? asg.missing : 0,
        assignmentCompletionRate:
          asg && asg.total > 0 ? round2((asg.submitted / asg.total) * 100) : null,
      };
    });

  // Monthly performance trend
  const monthlyPerfMap = new Map();
  for (const pt of performanceTimeline) {
    if (!pt.period) continue;
    const entry = monthlyPerfMap.get(pt.period) || { period: pt.period, scores: [] };
    entry.scores.push(pt.percentage);
    monthlyPerfMap.set(pt.period, entry);
  }
  const monthlyPerformanceTrend = Array.from(monthlyPerfMap.values())
    .sort((a, b) => a.period.localeCompare(b.period))
    .map((m) => ({
      period: m.period,
      averagePercentage: round2(
        m.scores.reduce((s, v) => s + v, 0) / m.scores.length
      ),
      evaluationCount: m.scores.length,
    }));

  const examModuleNotice =
    examResults.length === 0
      ? "Standalone examination marks entry is not populated in MongoDB yet. Academic marks shown (if any) are derived solely from graded assignments in the Result collection."
      : "";

  return {
    studentInfo: {
      _id: student._id,
      studentId: student.studentId,
      name: `${student.firstName} ${student.lastName}`.trim(),
      firstName: student.firstName,
      lastName: student.lastName,
      institutionCode: student.institutionCode,
      collegeName: student.collegeName,
      course: student.course,
      department: student.department,
      academicYear: student.academicYear,
      semester: student.semester,
      section: student.section,
      selectedSubjects: (student.selectedSubjects || []).map((s) => ({
        _id: s._id,
        name: s.name,
        code: s.code,
        subjectType: s.subjectType,
      })),
    },
    attendance: {
      hasData: totalSessions > 0,
      percentage: effectiveAttendancePercentage,
      rawPercentage: rawAttendancePercentage,
      effectivePercentage: effectiveAttendancePercentage,
      totalSessions,
      presentCount,
      lateCount,
      absentCount,
      excusedAbsentByApprovedLeave,
      considerApprovedLeave,
      subjectWise: subjectWiseAttendance,
      monthlyTrend: monthlyAttendanceTrend,
      weeklyTrend: weeklyAttendanceTrend,
    },
    academics: {
      hasData: results.length > 0 || assignmentGrades.length > 0,
      hasStandaloneExamResults: examResults.length > 0,
      examModuleNotice,
      averagePercentage: avgAcademicPercentage,
      totalEvaluations: results.length || assignmentGrades.length,
      examResultsCount: examResults.length,
      assignmentResultsCount:
        assignmentDerivedResults.length || assignmentGrades.length,
      examResults,
      allResults: [...examResults, ...assignmentDerivedResults].sort(
        (a, b) => new Date(b.examDate) - new Date(a.examDate)
      ),
      improvementTrend,
      improvementDelta,
      monthlyTrend: monthlyPerformanceTrend,
      timeline: performanceTimeline,
    },
    assignments: {
      hasData: totalAssignments > 0,
      total: totalAssignments,
      submitted: submittedCount,
      evaluated: evaluatedCount,
      hasEvaluatedGrades: assignmentGrades.length > 0,
      pending: pendingAssignmentsCount,
      missing: overduePendingCount,
      overduePending: overduePendingCount,
      lateSubmissions: lateSubmissionsCount,
      completionRate: assignmentCompletionRate,
      averageGradePercentage: averageAssignmentGrade,
      pendingList: pendingAssignmentList,
      grades: assignmentGrades,
    },
    leaves: {
      approvedCount: approvedLeaves.length,
      pendingCount: pendingLeaves.length,
      approvedDays: approvedLeaveDays,
      approvedRecords: approvedLeaves,
      pendingRecords: pendingLeaves,
    },
    subjectWisePerformance,
    dataAvailability: {
      attendance: totalSessions > 0,
      academics: results.length > 0 || assignmentGrades.length > 0,
      examMarks: examResults.length > 0,
      assignments: totalAssignments > 0,
    },
    calculatedAt: new Date().toISOString(),
  };
};

module.exports = {
  getAssignedStudentScopeForTeacher,
  getStudentFullAnalytics,
};