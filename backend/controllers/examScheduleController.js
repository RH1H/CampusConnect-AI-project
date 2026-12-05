const mongoose = require("mongoose");
const ExamSchedule = require("../models/ExamSchedule");
const Subject = require("../models/Subject");
const Student = require("../models/Student");
const Parent = require("../models/Parent");
const TeacherAssignment = require("../models/TeacherAssignment");
const notificationService = require("../services/notificationService");

// =====================================
// HELPER FUNCTIONS
// =====================================

const escapeRegex = (val) =>
  String(val ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const exactRegex = (val) =>
  new RegExp(`^${escapeRegex(String(val ?? "").trim())}$`, "i");

const timeToMinutes = (timeStr) => {
  if (
    typeof timeStr !== "string" ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(timeStr)
  ) {
    return NaN;
  }

  const [h, m] = timeStr.split(":").map(Number);
  return h * 60 + m;
};

const normalizeExamDate = (value) => {
  if (!value) return null;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  date.setHours(0, 0, 0, 0);

  return date;
};

const getAdminId = (req) =>
  req.user?.id ||
  req.user?._id ||
  req.admin?.id ||
  req.admin?._id;

// =====================================
// COMMON EXAM CONFLICT CHECK
// =====================================

const checkExamConflict = async ({
  examId,
  institutionCode,
  course,
  academicYear,
  semester,
  section,
  examDate,
  startTime,
  endTime,
}) => {
  const targetDate = normalizeExamDate(examDate);

  if (!targetDate) {
    return false;
  }

  const nextDay = new Date(targetDate);
  nextDay.setDate(nextDay.getDate() + 1);

  const filter = {
    institutionCode: exactRegex(institutionCode),
    course: exactRegex(course),
    academicYear: exactRegex(academicYear),
    semester: exactRegex(semester),
    section: exactRegex(section),
    status: { $in: ["Scheduled", "Published"] },
    examDate: {
      $gte: targetDate,
      $lt: nextDay,
    },
  };

  // Exclude the current exam during editing.
  if (examId) {
    filter._id = { $ne: examId };
  }

  const existingExams = await ExamSchedule.find(filter).lean();

  const newStart = timeToMinutes(startTime);
  const newEnd = timeToMinutes(endTime);

  return existingExams.some((exam) => {
    const existingStart = timeToMinutes(exam.startTime);
    const existingEnd = timeToMinutes(exam.endTime);

    return (
      Math.max(newStart, existingStart) <
      Math.min(newEnd, existingEnd)
    );
  });
};

// =====================================
// ADMIN: CREATE EXAM SCHEDULE
// =====================================

const createExamSchedule = async (req, res) => {
  try {
    const {
      examName,
      examType,
      subjectId,
      institutionCode,
      course,
      department,
      academicYear,
      semester,
      section,
      examDate,
      startTime,
      endTime,
      examHall,
      maxMarks,
      instructions,
      status,
    } = req.body;

    if (
      !examName ||
      !examType ||
      !subjectId ||
      !institutionCode ||
      !course ||
      !academicYear ||
      !semester ||
      !section ||
      !examDate ||
      !startTime ||
      !endTime ||
      !examHall
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Please complete all required examination schedule fields.",
      });
    }

    // Validate subject ID.
    if (!mongoose.Types.ObjectId.isValid(subjectId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid subject ID.",
      });
    }

    // Validate examination date.
    const targetDate = normalizeExamDate(examDate);

    if (!targetDate) {
      return res.status(400).json({
        success: false,
        message: "Invalid examination date.",
      });
    }

    // Validate examination time.
    const startMinutes = timeToMinutes(startTime);
    const endMinutes = timeToMinutes(endTime);

    if (
      !Number.isFinite(startMinutes) ||
      !Number.isFinite(endMinutes)
    ) {
      return res.status(400).json({
        success: false,
        message: "Exam time must use the HH:mm format.",
      });
    }

    if (endMinutes <= startMinutes) {
      return res.status(400).json({
        success: false,
        message: "Exam end time must be after the start time.",
      });
    }

    // Verify subject belongs to the institution.
    const subject = await Subject.findOne({
      _id: subjectId,
      institutionCode: exactRegex(institutionCode),
    }).lean();

    if (!subject) {
      return res.status(404).json({
        success: false,
        message: "Subject not found in the selected institution.",
      });
    }

    const effectiveStatus = status || "Published";

    // Check overlapping examinations.
    if (["Scheduled", "Published"].includes(effectiveStatus)) {
      const hasOverlap = await checkExamConflict({
        institutionCode,
        course,
        academicYear,
        semester,
        section,
        examDate: targetDate,
        startTime,
        endTime,
      });

      if (hasOverlap) {
        return res.status(409).json({
          success: false,
          message:
            "Time conflict detected! Another examination is already scheduled for this cohort during this time interval.",
        });
      }
    }

    const adminId = getAdminId(req);

    const exam = await ExamSchedule.create({
      examName: examName.trim(),
      examType,
      subject: subject._id,
      subjectName: subject.name,
      subjectCode: subject.code,
      institutionCode: institutionCode.trim().toUpperCase(),
      course: course.trim(),
      department: department?.trim() || subject.department || "",
      academicYear: academicYear.trim(),
      semester: semester.trim(),
      section: section.trim(),
      examDate: targetDate,
      startTime,
      endTime,
      examHall: examHall.trim(),
      maxMarks: Number(maxMarks) || 100,
      instructions:
        instructions?.trim() ||
        "Report 15 minutes before the exam.",
      status: effectiveStatus,
      createdBy: adminId,
    });

    // Send notifications when examination is published.
    if (exam.status === "Published") {
      notificationService
        .sendExamScheduleNotifications({
          exam,
          action: "published",
          adminId,
        })
        .catch(console.error);
    }

    return res.status(201).json({
      success: true,
      message: "Examination scheduled successfully.",
      exam,
    });
  } catch (error) {
    console.error("Create Exam Schedule Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message || "Failed to schedule exam.",
    });
  }
};

// =====================================
// ADMIN: UPDATE EXAM SCHEDULE
// =====================================

const updateExamSchedule = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid exam schedule ID.",
      });
    }

    const currentExam = await ExamSchedule.findById(id);

    if (!currentExam) {
      return res.status(404).json({
        success: false,
        message: "Exam schedule not found.",
      });
    }

    // Allow only supported examination fields.
    const allowedFields = [
      "examName",
      "examType",
      "subjectId",
      "subject",
      "institutionCode",
      "course",
      "department",
      "academicYear",
      "semester",
      "section",
      "examDate",
      "startTime",
      "endTime",
      "examHall",
      "maxMarks",
      "instructions",
      "status",
    ];

    const updates = {};

    for (const field of allowedFields) {
      if (
        Object.prototype.hasOwnProperty.call(req.body, field)
      ) {
        updates[field] = req.body[field];
      }
    }

    // Normalize string fields.
    const stringFields = [
      "examName",
      "institutionCode",
      "course",
      "department",
      "academicYear",
      "semester",
      "section",
      "examHall",
      "instructions",
    ];

    for (const field of stringFields) {
      if (typeof updates[field] === "string") {
        updates[field] = updates[field].trim();
      }
    }

    if (typeof updates.institutionCode === "string") {
      updates.institutionCode =
        updates.institutionCode.toUpperCase();
    }

    // Normalize and validate the updated date.
    if (
      Object.prototype.hasOwnProperty.call(updates, "examDate")
    ) {
      const normalizedDate = normalizeExamDate(updates.examDate);

      if (!normalizedDate) {
        return res.status(400).json({
          success: false,
          message: "Invalid examination date.",
        });
      }

      updates.examDate = normalizedDate;
    }

    // Combine existing values with updated values.
    const effectiveDate =
      updates.examDate ?? currentExam.examDate;

    const effectiveStart =
      updates.startTime ?? currentExam.startTime;

    const effectiveEnd =
      updates.endTime ?? currentExam.endTime;

    const effectiveInstitution =
      updates.institutionCode ?? currentExam.institutionCode;

    const effectiveCourse =
      updates.course ?? currentExam.course;

    const effectiveAcademicYear =
      updates.academicYear ?? currentExam.academicYear;

    const effectiveSemester =
      updates.semester ?? currentExam.semester;

    const effectiveSection =
      updates.section ?? currentExam.section;

    const effectiveStatus =
      updates.status ?? currentExam.status;

    // Reject empty required fields.
    if (
      !effectiveInstitution ||
      !effectiveCourse ||
      !effectiveAcademicYear ||
      !effectiveSemester ||
      !effectiveSection ||
      !(updates.examName ?? currentExam.examName) ||
      !(updates.examHall ?? currentExam.examHall)
    ) {
      return res.status(400).json({
        success: false,
        message: "Required examination fields cannot be empty.",
      });
    }

    // Validate effective examination time.
    const startMinutes = timeToMinutes(effectiveStart);
    const endMinutes = timeToMinutes(effectiveEnd);

    if (
      !Number.isFinite(startMinutes) ||
      !Number.isFinite(endMinutes)
    ) {
      return res.status(400).json({
        success: false,
        message: "Exam time must use the HH:mm format.",
      });
    }

    if (endMinutes <= startMinutes) {
      return res.status(400).json({
        success: false,
        message: "Exam end time must be after the start time.",
      });
    }

    // Verify subject when subject or institution changes.
    const subjectChanged =
      Object.prototype.hasOwnProperty.call(updates, "subjectId") ||
      Object.prototype.hasOwnProperty.call(updates, "subject") ||
      Object.prototype.hasOwnProperty.call(
        updates,
        "institutionCode"
      );

    if (subjectChanged) {
      const effectiveSubjectId =
        updates.subjectId ??
        updates.subject ??
        currentExam.subject;

      if (!mongoose.Types.ObjectId.isValid(effectiveSubjectId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid subject ID.",
        });
      }

      const subject = await Subject.findOne({
        _id: effectiveSubjectId,
        institutionCode: exactRegex(effectiveInstitution),
      }).lean();

      if (!subject) {
        return res.status(404).json({
          success: false,
          message: "Subject not found in the selected institution.",
        });
      }

      updates.subject = subject._id;
      updates.subjectName = subject.name;
      updates.subjectCode = subject.code;
    }

    delete updates.subjectId;

    // Fields that can affect examination conflicts.
    const conflictFields = [
      "examDate",
      "startTime",
      "endTime",
      "institutionCode",
      "course",
      "academicYear",
      "semester",
      "section",
      "status",
    ];

    const requiresConflictCheck = conflictFields.some(
      (field) =>
        Object.prototype.hasOwnProperty.call(updates, field)
    );

    // Check conflicts before saving updated exam.
    if (
      requiresConflictCheck &&
      ["Scheduled", "Published"].includes(effectiveStatus)
    ) {
      const hasOverlap = await checkExamConflict({
        examId: currentExam._id,
        institutionCode: effectiveInstitution,
        course: effectiveCourse,
        academicYear: effectiveAcademicYear,
        semester: effectiveSemester,
        section: effectiveSection,
        examDate: effectiveDate,
        startTime: effectiveStart,
        endTime: effectiveEnd,
      });

      if (hasOverlap) {
        return res.status(409).json({
          success: false,
          message:
            "Time conflict detected with another examination for this cohort.",
        });
      }
    }

    // Identify actual schedule changes.
    const scheduleFields = [
      "examDate",
      "startTime",
      "endTime",
      "examHall",
      "institutionCode",
      "course",
      "academicYear",
      "semester",
      "section",
      "subject",
      "examName",
    ];

    const isRescheduled = scheduleFields.some((field) => {
      if (
        !Object.prototype.hasOwnProperty.call(updates, field)
      ) {
        return false;
      }

      if (field === "examDate") {
        return (
          new Date(updates[field]).getTime() !==
          new Date(currentExam[field]).getTime()
        );
      }

      return (
        String(updates[field] ?? "") !==
        String(currentExam[field] ?? "")
      );
    });

    const previousStatus = currentExam.status;

    // Save updated examination.
    const updatedExam = await ExamSchedule.findByIdAndUpdate(
      id,
      { $set: updates },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!updatedExam) {
      return res.status(404).json({
        success: false,
        message: "Exam schedule not found.",
      });
    }

    const adminId = getAdminId(req);

    // Determine appropriate notification action.
    let notificationAction = null;

    if (
      previousStatus !== "Published" &&
      updatedExam.status === "Published"
    ) {
      notificationAction = "published";
    } else if (
      previousStatus !== "Cancelled" &&
      updatedExam.status === "Cancelled"
    ) {
      notificationAction = "cancelled";
    } else if (
      isRescheduled &&
      updatedExam.status === "Published"
    ) {
      notificationAction = "updated";
    }

    if (notificationAction) {
      notificationService
        .sendExamScheduleNotifications({
          exam: updatedExam,
          action: notificationAction,
          adminId,
        })
        .catch(console.error);
    }

    return res.status(200).json({
      success: true,
      message: "Examination schedule updated successfully.",
      exam: updatedExam,
    });
  } catch (error) {
    console.error("Update Exam Schedule Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update exam schedule.",
    });
  }
};

// =====================================
// ADMIN: CANCEL EXAM SCHEDULE
// =====================================

const cancelExamSchedule = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid exam schedule ID.",
      });
    }

    const currentExam = await ExamSchedule.findById(id);

    if (!currentExam) {
      return res.status(404).json({
        success: false,
        message: "Exam schedule not found.",
      });
    }

    // Avoid repeated cancellation notifications.
    if (currentExam.status === "Cancelled") {
      return res.status(200).json({
        success: true,
        message: "Examination is already cancelled.",
        exam: currentExam,
      });
    }

    const exam = await ExamSchedule.findOneAndUpdate(
      {
        _id: id,
        status: { $ne: "Cancelled" },
      },
      {
        $set: { status: "Cancelled" },
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!exam) {
      return res.status(409).json({
        success: false,
        message: "Exam status changed. Please refresh and try again.",
      });
    }

    notificationService
      .sendExamScheduleNotifications({
        exam,
        action: "cancelled",
        adminId: getAdminId(req),
      })
      .catch(console.error);

    return res.status(200).json({
      success: true,
      message: "Examination cancelled.",
      exam,
    });
  } catch (error) {
    console.error("Cancel Exam Schedule Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to cancel exam schedule.",
    });
  }
};

// =====================================
// ADMIN: GET EXAM SCHEDULES
// =====================================

const getAdminExamSchedules = async (req, res) => {
  try {
    const {
      institutionCode,
      course,
      academicYear,
      semester,
      section,
      status,
    } = req.query;

    const filter = {};

    if (institutionCode?.trim()) {
      filter.institutionCode = exactRegex(institutionCode);
    }

    if (course && course !== "all") {
      filter.course = exactRegex(course);
    }

    if (academicYear && academicYear !== "all") {
      filter.academicYear = exactRegex(academicYear);
    }

    if (semester && semester !== "all") {
      filter.semester = exactRegex(semester);
    }

    if (section && section !== "all") {
      filter.section = exactRegex(section);
    }

    if (status && status !== "all") {
      filter.status = status;
    }

    const exams = await ExamSchedule.find(filter)
      .populate("subject", "name code credits")
      .sort({ examDate: 1, startTime: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: exams.length,
      exams,
    });
  } catch (error) {
    console.error("Get Admin Exams Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load exam schedules.",
    });
  }
};

// =====================================
// TEACHER EXAM SCHEDULES
// =====================================

const getTeacherExamSchedules = async (req, res) => {
  try {
    const teacher = req.teacher;

    const assignments = await TeacherAssignment.find({
      teacher: teacher._id,
      institutionCode: exactRegex(teacher.institutionCode),
      status: "Active",
    }).lean();

    if (!assignments.length) {
      return res.status(200).json({
        success: true,
        count: 0,
        exams: [],
      });
    }

    const cohortConditions = assignments.map((assignment) => ({
      course: exactRegex(assignment.course),
      academicYear: exactRegex(assignment.academicYear),
      semester: exactRegex(assignment.semester),
      section: exactRegex(assignment.section),
    }));

    const exams = await ExamSchedule.find({
      institutionCode: exactRegex(teacher.institutionCode),
      status: {
        $in: ["Published", "Completed"],
      },
      $or: cohortConditions,
    })
      .sort({ examDate: 1, startTime: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: exams.length,
      exams,
    });
  } catch (error) {
    console.error("Get Teacher Exams Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve exam schedules.",
    });
  }
};

// =====================================
// STUDENT EXAM SCHEDULES
// =====================================

const getStudentExamSchedules = async (req, res) => {
  try {
    const student = await Student.findById(req.user.id).lean();

    if (!student || student.status !== "Active") {
      return res.status(403).json({
        success: false,
        message: "Active student account required.",
      });
    }

    const filter = {
      institutionCode: exactRegex(student.institutionCode),
      course: exactRegex(student.course),
      academicYear: exactRegex(student.academicYear),
      semester: exactRegex(student.semester),
      section: exactRegex(student.section),
      status: {
        $in: ["Published", "Completed"],
      },
    };

    if (
      Array.isArray(student.selectedSubjects) &&
      student.selectedSubjects.length > 0
    ) {
      filter.subject = {
        $in: student.selectedSubjects,
      };
    }

    const exams = await ExamSchedule.find(filter)
      .populate("subject", "name code credits")
      .sort({ examDate: 1, startTime: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: exams.length,
      exams,
    });
  } catch (error) {
    console.error("Get Student Exams Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load exam schedules.",
    });
  }
};

// =====================================
// PARENT EXAM SCHEDULES
// =====================================

const getParentExamSchedules = async (req, res) => {
  try {
    const parent = await Parent.findById(req.parentId).lean();

    if (
      !parent ||
      parent.status !== "Active" ||
      !parent.student
    ) {
      return res.status(403).json({
        success: false,
        message: "Active linked parent required.",
      });
    }

    const student = await Student.findById(parent.student).lean();

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Linked student record not found.",
      });
    }

    const filter = {
      institutionCode: exactRegex(student.institutionCode),
      course: exactRegex(student.course),
      academicYear: exactRegex(student.academicYear),
      semester: exactRegex(student.semester),
      section: exactRegex(student.section),
      status: {
        $in: ["Published", "Completed"],
      },
    };

    if (
      Array.isArray(student.selectedSubjects) &&
      student.selectedSubjects.length > 0
    ) {
      filter.subject = {
        $in: student.selectedSubjects,
      };
    }

    const exams = await ExamSchedule.find(filter)
      .populate("subject", "name code credits")
      .sort({ examDate: 1, startTime: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: exams.length,
      exams,
      studentName: `${student.firstName} ${student.lastName}`,
    });
  } catch (error) {
    console.error("Get Parent Exams Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load exam schedules.",
    });
  }
};

// =====================================
// EXPORT CONTROLLERS
// =====================================

module.exports = {
  createExamSchedule,
  updateExamSchedule,
  cancelExamSchedule,
  getAdminExamSchedules,
  getTeacherExamSchedules,
  getStudentExamSchedules,
  getParentExamSchedules,
};