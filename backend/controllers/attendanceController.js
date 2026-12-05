
const mongoose = require("mongoose");

const Attendance = require("../models/Attendance");
const TeacherAssignment = require("../models/TeacherAssignment");
const Student = require("../models/Student");
const Subject = require("../models/Subject");
const Parent = require("../models/Parent");
const LeaveRequest = require("../models/LeaveRequest");
const { sendAbsenceNotifications } = require("../services/notificationService");

// Normalize values for case-insensitive comparison.
const normalize = (value) =>
  String(value ?? "").trim().toLowerCase();

// Case-insensitive exact match regex helper.
const exactRegex = (value) =>
  new RegExp(
    `^${String(value ?? "")
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
    "i"
  );

// Validate YYYY-MM-DD and reject invalid calendar dates.
const isValidDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
};

// Fetch active Approved leaves covering a specific YYYY-MM-DD date for a set of student ObjectIds.
const getApprovedLeavesMapForDate = async (
  studentIds,
  institutionCode,
  date
) => {
  if (!Array.isArray(studentIds) || studentIds.length === 0 || !isValidDate(date)) {
    return {};
  }

  const leaves = await LeaveRequest.find({
    student: { $in: studentIds },
    institutionCode: exactRegex(institutionCode),
    status: "Approved",
    startDateKey: { $lte: date },
    endDateKey: { $gte: date },
  })
    .select("student leaveId leaveType startDateKey endDateKey totalDays reason reviewedByName")
    .lean();

  const map = {};
  for (const leave of leaves) {
    map[String(leave.student)] = {
      _id: leave._id,
      leaveId: leave.leaveId,
      leaveType: leave.leaveType,
      startDateKey: leave.startDateKey,
      endDateKey: leave.endDateKey,
      totalDays: leave.totalDays,
      reason: leave.reason,
      reviewedByName: leave.reviewedByName || "",
    };
  }
  return map;
};

// Get assignment and verify that it belongs to the logged-in teacher.
const getTeacherAssignment = async (assignmentId, teacher) => {
  if (!mongoose.Types.ObjectId.isValid(assignmentId)) {
    return null;
  }

  return TeacherAssignment.findOne({
    _id: assignmentId,
    teacher: teacher._id,
    institutionCode: exactRegex(teacher.institutionCode),
    status: "Active",
  });
};

// Get students eligible for this assignment.
// Matches students who selected the subject OR belong to the assignment's department.
const getEligibleStudents = async (assignment) => {
  const subjects = await Subject.find({
    institutionCode: exactRegex(assignment.institutionCode),
    course: exactRegex(assignment.course),
    academicYear: exactRegex(assignment.academicYear),
    semester: exactRegex(assignment.semester),
    status: "Active",
  }).select("_id name subjectType");

  const assignedSubject = subjects.find(
    (subject) =>
      normalize(subject.name) === normalize(assignment.subject)
  );

  const query = {
    institutionCode: exactRegex(assignment.institutionCode),
    course: exactRegex(assignment.course),
    academicYear: exactRegex(assignment.academicYear),
    semester: exactRegex(assignment.semester),
    section: exactRegex(assignment.section),
    status: "Active",
  };

  if (assignedSubject?.subjectType === "Elective") {
    query.selectedSubjects = assignedSubject._id;
  } else if (assignedSubject && assignment.department) {
    query.$or = [
      { selectedSubjects: assignedSubject._id },
      { department: exactRegex(assignment.department) },
    ];
  } else if (assignedSubject) {
    query.selectedSubjects = assignedSubject._id;
  } else if (assignment.department) {
    query.department = exactRegex(assignment.department);
  }

  return Student.find(query).select(
    "studentId firstName lastName institutionCode collegeName course department academicYear semester section selectedSubjects"
  );
};

// Create attendance summary.
const createSummary = (records) => {
  const totalStudents = records.length;

  const present = records.filter(
    (record) => record.status === "Present"
  ).length;

  const absent = records.filter(
    (record) => record.status === "Absent"
  ).length;

  const attendanceRate =
    totalStudents === 0
      ? 0
      : Number(((present / totalStudents) * 100).toFixed(2));

  return {
    totalStudents,
    present,
    absent,
    attendanceRate,
  };
};

// Find the logged-in student using identity from the verified JWT.
// Never accept a student ID from query parameters or request body.
const getLoggedInStudent = async (user) => {
  if (!user) {
    return null;
  }

  const possibleIds = [
    user._id,
    user.id,
    user.studentObjectId,
    user.sub,
  ];

  for (const id of possibleIds) {
    if (id && mongoose.Types.ObjectId.isValid(String(id))) {
      const student = await Student.findById(id).select(
        "_id studentId firstName lastName institutionCode course section semester"
      );

      if (student) {
        return student;
      }
    }
  }

  const studentId = user.studentId;

  if (studentId) {
    const query = {
      studentId: String(studentId),
    };

    if (user.institutionCode) {
      query.institutionCode = exactRegex(user.institutionCode);
    }

    return Student.findOne(query).select(
      "_id studentId firstName lastName institutionCode course section semester"
    );
  }

  return null;
};

// GET /api/attendance/assignment/:assignmentId/students?date=YYYY-MM-DD (optional date)
const getAssignmentStudents = async (req, res) => {
  try {
    const assignment = await getTeacherAssignment(
      req.params.assignmentId,
      req.teacher
    );

    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: "Assignment not found or access denied.",
      });
    }

    const students = await getEligibleStudents(assignment);
    const { date } = req.query;

    const approvedLeaves =
      date && isValidDate(date)
        ? await getApprovedLeavesMapForDate(
            students.map((s) => s._id),
            assignment.institutionCode,
            date
          )
        : {};

    return res.status(200).json({
      success: true,
      totalStudents: students.length,
      students,
      approvedLeaves,
    });
  } catch (error) {
    console.error("Get attendance students error:", error?.code || "FETCH_ERROR");

    return res.status(500).json({
      success: false,
      message: "Failed to load assignment students.",
    });
  }
};

// GET /api/attendance?assignmentId=...&date=YYYY-MM-DD
const getAttendance = async (req, res) => {
  try {
    const { assignmentId, date } = req.query;

    if (!assignmentId || !date || !isValidDate(date)) {
      return res.status(400).json({
        success: false,
        message: "Valid assignmentId and date are required.",
      });
    }

    const assignment = await getTeacherAssignment(
      assignmentId,
      req.teacher
    );

    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: "Assignment not found or access denied.",
      });
    }

    const eligibleStudents = await getEligibleStudents(assignment);
    const eligibleStudentIds = eligibleStudents.map((student) => student._id);
    const eligibleIds = new Set(
      eligibleStudentIds.map((id) => id.toString())
    );

    const [attendance, approvedLeaves] = await Promise.all([
      Attendance.findOne({
        assignment: assignment._id,
        date,
      }).populate(
        "records.student",
        "studentId firstName lastName"
      ),
      getApprovedLeavesMapForDate(
        eligibleStudentIds,
        assignment.institutionCode,
        date
      ),
    ]);

    const validRecords = (attendance?.records || []).filter(
      (record) =>
        record.student &&
        eligibleIds.has(record.student._id.toString())
    );

    const records = validRecords.map((record) => ({
      student: record.student,
      status: record.status,
      remarks: record.remarks || "",
    }));

    return res.status(200).json({
      success: true,
      records,
      approvedLeaves,
      isLocked: Boolean(attendance),
      message: attendance
        ? "Attendance has already been submitted and is locked."
        : "Attendance has not been submitted yet.",
      summary: createSummary(records),
    });
  } catch (error) {
    console.error("Get attendance error:", error?.code || "FETCH_ERROR");

    return res.status(500).json({
      success: false,
      message: "Failed to load attendance.",
    });
  }
};

// POST /api/attendance
// Teacher can submit attendance only once per assignment and date.
const saveAttendance = async (req, res) => {
  try {
    const { assignmentId, date, records } = req.body;

    if (!assignmentId || !date || !isValidDate(date)) {
      return res.status(400).json({
        success: false,
        message: "Valid assignmentId and date are required.",
      });
    }

    if (!Array.isArray(records) || records.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Attendance records are required.",
      });
    }

    const assignment = await getTeacherAssignment(
      assignmentId,
      req.teacher
    );

    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: "Assignment not found or access denied.",
      });
    }

    const existingAttendance = await Attendance.findOne({
      assignment: assignment._id,
      date,
    }).select("_id");

    if (existingAttendance) {
      return res.status(403).json({
        success: false,
        isLocked: true,
        message:
          "Attendance has already been submitted. Teachers cannot modify saved attendance. Please contact the administrator.",
      });
    }

    const eligibleStudents = await getEligibleStudents(assignment);

    if (eligibleStudents.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No eligible students found for this assignment.",
      });
    }

    const eligibleIds = new Set(
      eligibleStudents.map((student) => student._id.toString())
    );

    const submittedIds = new Set();
    const cleanRecords = [];

    for (const record of records) {
      const studentId = String(record.studentId || "");

      if (!mongoose.Types.ObjectId.isValid(studentId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid student ID in attendance records.",
        });
      }

      if (!eligibleIds.has(studentId)) {
        return res.status(403).json({
          success: false,
          message:
            "One or more students do not belong to this assignment.",
        });
      }

      if (submittedIds.has(studentId)) {
        return res.status(400).json({
          success: false,
          message: "Duplicate student attendance record submitted.",
        });
      }

      if (!["Present", "Absent"].includes(record.status)) {
        return res.status(400).json({
          success: false,
          message: "Attendance status must be Present or Absent.",
        });
      }

      submittedIds.add(studentId);

      cleanRecords.push({
        student: studentId,
        status: record.status,
        remarks: String(record.remarks || "").trim(),
      });
    }

    if (submittedIds.size !== eligibleIds.size) {
      return res.status(400).json({
        success: false,
        message:
          "Please mark attendance for every student before saving.",
      });
    }

    // Save attendance first; notifications must only run after successful persistence.
    const attendance = await Attendance.create({
      assignment: assignment._id,
      teacher: req.teacher._id,
      institutionCode: assignment.institutionCode,
      course: assignment.course,
      section: assignment.section,
      date,
      records: cleanRecords,
    });

    let notificationSummary = {
      totalAlerts: 0,
      inAppSent: 0,
      emailsSent: 0,
      smsAccepted: 0,
      smsDelivered: 0,
      smsSent: 0,
      skipped: 0,
      skippedDuplicates: 0,
      suppressedApprovedLeave: 0,
      failed: 0,
      results: [],
    };

    const absentRecords = cleanRecords.filter(
      (record) => record.status === "Absent"
    );

    if (absentRecords.length > 0) {
      try {
        const studentMap = new Map(
          eligibleStudents.map((student) => [
            student._id.toString(),
            student,
          ])
        );

        const absentStudentIds = absentRecords.map(
          (record) => record.student
        );

        // Institution policy: prevent incorrect absence alerts for approved leave (enabled by default unless disabled by policy)
        const suppressOnApprovedLeave =
          process.env.SUPPRESS_ABSENCE_ALERTS_ON_APPROVED_LEAVE !== "false";

        const approvedLeavesMap = suppressOnApprovedLeave
          ? await getApprovedLeavesMapForDate(
              absentStudentIds,
              assignment.institutionCode,
              date
            )
          : {};

        const unexcusedAbsentRecords = absentRecords.filter((record) => {
          if (approvedLeavesMap[String(record.student)]) {
            notificationSummary.suppressedApprovedLeave += 1;
            return false;
          }
          return true;
        });

        const unexcusedAbsentStudentIds = unexcusedAbsentRecords.map(
          (record) => record.student
        );

        if (unexcusedAbsentStudentIds.length > 0) {
          // Verified and active parents belonging to the same institution
          const linkedParents = await Parent.find({
            student: { $in: unexcusedAbsentStudentIds },
            institutionCode: exactRegex(assignment.institutionCode),
            status: "Active",
          })
            .select(
              "firstName lastName email mobile student notificationPreferences"
            )
            .lean();

          const alerts = [];

          for (const absentRecord of unexcusedAbsentRecords) {
            const studentObj = studentMap.get(String(absentRecord.student));
            if (!studentObj) continue;

            const studentParents = linkedParents.filter(
              (parent) =>
                parent.student &&
                parent.student.toString() === String(absentRecord.student)
            );

            for (const parent of studentParents) {
              alerts.push({
                attendanceId: attendance._id,
                assignmentId: assignment._id,
                parentId: parent._id,
                studentObjectId: studentObj._id,
                toEmail: parent.email,
                toMobile: parent.mobile,
                emailEnabled: parent.notificationPreferences?.email !== false,
                smsEnabled: parent.notificationPreferences?.sms !== false,
                inAppEnabled: parent.notificationPreferences?.inApp !== false,
                parentName:
                  `${parent.firstName || ""} ${parent.lastName || ""}`.trim() ||
                  "Parent",
                studentName: `${studentObj.firstName || ""} ${studentObj.lastName || ""}`.trim(),
                studentId: studentObj.studentId,
                institutionCode: assignment.institutionCode,
                institutionName: studentObj.collegeName || "",
                subject: assignment.subject,
                course: assignment.course,
                section: assignment.section,
                date,
                remarks: absentRecord.remarks,
              });
            }
          }

          if (alerts.length > 0) {
            const dispatchResult = await sendAbsenceNotifications(alerts);
            notificationSummary = {
              ...dispatchResult,
              suppressedApprovedLeave:
                notificationSummary.suppressedApprovedLeave,
            };
          }
        }
      } catch (notifyErr) {
        console.error(
          "Absence notification dispatch error:",
          notifyErr?.code || "DISPATCH_ERROR"
        );
      }
    }

    return res.status(201).json({
      success: true,
      isLocked: true,
      message: "Attendance submitted successfully and is now locked.",
      summary: createSummary(cleanRecords),
      attendanceId: attendance._id,
      notifications: notificationSummary,
    });
  } catch (error) {
    console.error("Save attendance error:", error?.code || "SAVE_ERROR");

    if (error.code === 11000) {
      return res.status(403).json({
        success: false,
        isLocked: true,
        message:
          "Attendance has already been submitted and is locked. Teachers cannot modify it.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to save attendance.",
    });
  }
};

// GET /api/attendance/student
// Student can view only their own attendance records.
const getStudentAttendance = async (req, res) => {
  try {
    const student = await getLoggedInStudent(req.user);

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student profile not found for this account.",
      });
    }

    const attendanceDocuments = await Attendance.find({
      institutionCode: exactRegex(student.institutionCode),
      "records.student": student._id,
    })
      .populate(
        "assignment",
        "subject course section academicYear semester"
      )
      .sort({ date: -1 });

    const records = [];

    for (const attendance of attendanceDocuments) {
      const studentRecord = attendance.records.find(
        (record) =>
          record.student &&
          record.student.toString() === student._id.toString()
      );

      if (!studentRecord) {
        continue;
      }

      const assignment = attendance.assignment;

      records.push({
        attendanceId: attendance._id,
        date: attendance.date,
        assignmentId: assignment?._id || attendance.assignment,
        subject: assignment?.subject || "Subject",
        course: assignment?.course || attendance.course,
        section: assignment?.section || attendance.section,
        academicYear: assignment?.academicYear || "",
        semester: assignment?.semester || "",
        status: studentRecord.status,
        remarks: studentRecord.remarks || "",
      });
    }

    const present = records.filter(
      (record) => record.status === "Present"
    ).length;

    const absent = records.filter(
      (record) => record.status === "Absent"
    ).length;

    const late = records.filter(
      (record) => record.status === "Late"
    ).length;

    const totalRecords = records.length;

    const attendanceRate =
      totalRecords === 0
        ? 0
        : Number(((present / totalRecords) * 100).toFixed(2));

    return res.status(200).json({
      success: true,
      student: {
        id: student._id,
        studentId: student.studentId,
        firstName: student.firstName,
        lastName: student.lastName,
      },
      records,
      summary: {
        totalRecords,
        present,
        absent,
        late,
        attendanceRate,
        presentCount: present,
        absentCount: absent,
      },
      message:
        totalRecords > 0
          ? "Student attendance loaded successfully."
          : "No attendance records available yet.",
    });
  } catch (error) {
    console.error("Get student attendance error:", error?.code || "FETCH_ERROR");

    return res.status(500).json({
      success: false,
      message: "Failed to load student attendance.",
    });
  }
};

module.exports = {
  getAssignmentStudents,
  getAttendance,
  saveAttendance,
  getStudentAttendance,
};