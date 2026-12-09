const mongoose = require("mongoose");
const Meeting = require("../models/Meeting");
const Student = require("../models/Student");
const Teacher = require("../models/Teacher");
const Parent = require("../models/Parent");
const TeacherAssignment = require("../models/TeacherAssignment");
const Notification = require("../models/Notification");

const exactRegex = (value) =>
  new RegExp(
    `^${String(value ?? "")
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
    "i"
  );

/**
 * Request parent-teacher meeting
 */
const requestMeeting = async (req, res) => {
  try {
    const { studentId } = req.params;
    const {
      meetingDate,
      meetingTime,
      duration,
      purpose,
      additionalNotes,
      teacherId: requestedTeacherId,
    } = req.body || {};

    if (!studentId || !mongoose.Types.ObjectId.isValid(studentId)) {
      return res.status(400).json({
        success: false,
        message: "Valid Student ID is required.",
      });
    }

    if (!meetingDate) {
      return res.status(400).json({
        success: false,
        message: "Meeting date is required.",
      });
    }

    const parsedDate = new Date(meetingDate);
    if (Number.isNaN(parsedDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: "Invalid meeting date.",
      });
    }

    const student = await Student.findById(studentId).lean();
    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student not found.",
      });
    }

    let teacher = null;
    let parent = null;
    let requestedBy = "parent";

    if (req.teacher) {
      requestedBy = "teacher";
      teacher = await Teacher.findById(req.teacher._id).lean();
      parent = await Parent.findOne({
        student: student._id,
        institutionCode: exactRegex(student.institutionCode),
        status: "Active",
      }).lean();
    } else if (req.parentId) {
      requestedBy = "parent";
      parent = await Parent.findById(req.parentId).lean();

      if (!parent || parent.status !== "Active") {
        return res.status(403).json({
          success: false,
          message: "Active parent account required.",
        });
      }

      if (String(parent.student) !== String(student._id)) {
        return res.status(403).json({
          success: false,
          message:
            "You can only request meetings for your verified linked child.",
        });
      }

      if (
        requestedTeacherId &&
        mongoose.Types.ObjectId.isValid(requestedTeacherId)
      ) {
        teacher = await Teacher.findOne({
          _id: requestedTeacherId,
          institutionCode: exactRegex(student.institutionCode),
          status: "Active",
        }).lean();
      }

      if (!teacher) {
        const assignments = await TeacherAssignment.find({
          institutionCode: exactRegex(student.institutionCode),
          course: exactRegex(student.course),
          academicYear: exactRegex(student.academicYear),
          semester: exactRegex(student.semester),
          section: exactRegex(student.section),
          status: "Active",
        })
          .select("teacher department")
          .lean();

        const teacherIds = assignments.map((a) => a.teacher).filter(Boolean);
        if (teacherIds.length > 0) {
          // Prefer a teacher in the student's department if available
          const deptMatch = assignments.find(
            (a) =>
              a.teacher &&
              String(a.department || "").trim().toLowerCase() ===
                String(student.department || "").trim().toLowerCase()
          );

          if (deptMatch) {
            teacher = await Teacher.findOne({
              _id: deptMatch.teacher,
              status: "Active",
            }).lean();
          }

          if (!teacher) {
            teacher = await Teacher.findOne({
              _id: { $in: teacherIds },
              status: "Active",
            }).lean();
          }
        }
      }
    } else {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    if (!teacher) {
      return res.status(400).json({
        success: false,
        message: "No active assigned teacher found for your child's class yet.",
      });
    }

    if (!parent) {
      return res.status(400).json({
        success: false,
        message: "No active linked parent found for this student.",
      });
    }

    const allowedPurposes = [
      "academic_progress",
      "behavior_issues",
      "career_guidance",
      "parent_communication",
      "other",
    ];
    const safePurpose = allowedPurposes.includes(purpose)
      ? purpose
      : "academic_progress";

    const meeting = await Meeting.create({
      student: student._id,
      studentId: student.studentId,
      teacher: teacher._id,
      teacherId: teacher.teacherId || String(teacher._id),
      parent: parent._id,
      parentId: String(parent._id),
      institutionCode: String(student.institutionCode || "").toUpperCase(),
      meetingDate: parsedDate,
      meetingTime: String(meetingTime || "").trim(),
      duration: Number(duration) || 30,
      purpose: safePurpose,
      additionalNotes: String(additionalNotes || "").trim(),
      status: "requested",
      requestedBy,
    });

    // Notify assigned teacher (non-blocking)
    try {
      const parentName = `${parent.firstName || ""} ${parent.lastName || ""}`.trim();
      const studentName = `${student.firstName || ""} ${student.lastName || ""}`.trim();
      await Notification.create({
        recipient: teacher._id,
        recipientModel: "Teacher",
        recipientRole: "teacher",
        sender: parent._id,
        senderModel: "Parent",
        title: "New Parent Meeting Request",
        message: `${parentName} (Parent of ${studentName}) requested a meeting on ${parsedDate.toLocaleDateString(
          "en-IN"
        )} regarding ${safePurpose.replace(/_/g, " ")}.`,
        type: "meeting",
        channel: "in_app",
        deliveryStatus: "sent",
        relatedStudent: student._id,
        relatedMeeting: meeting._id,
        link: "/teacher/dashboard/messages",
        institutionCode: String(student.institutionCode || "").toUpperCase(),
        priority: "medium",
      });
    } catch {
      // Never fail meeting creation if notification insert fails
    }

    return res.status(201).json({
      success: true,
      message: "Meeting request submitted successfully.",
      meeting,
    });
  } catch (error) {
    console.error("Request meeting error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to request meeting",
    });
  }
};

/**
 * Get student's meetings
 */
const getStudentMeetings = async (req, res) => {
  try {
    const studentId = req.user?.id || req.studentId || req.params?.studentId;

    if (!studentId) {
      return res.status(401).json({
        success: false,
        message: "Student authentication required",
      });
    }

    const student = await Student.findById(studentId);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student not found",
      });
    }

    const meetings = await Meeting.find({
      student: studentId,
    })
      .populate("teacher", "firstName lastName teacherId")
      .populate("parent", "firstName lastName")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: meetings.length,
      meetings,
    });
  } catch (error) {
    console.error("Get meetings error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch meetings",
    });
  }
};

/**
 * Get parent's meetings
 */
const getParentMeetings = async (req, res) => {
  try {
    if (!req.parentId) {
      return res.status(401).json({
        success: false,
        message: "Parent authentication required",
      });
    }

    const meetings = await Meeting.find({
      parent: req.parentId,
    })
      .populate("teacher", "firstName lastName teacherId department")
      .populate("student", "studentId firstName lastName")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: meetings.length,
      meetings,
    });
  } catch (error) {
    console.error("Get parent meetings error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch meetings",
    });
  }
};

/**
 * Get teacher's meetings
 */
const getTeacherMeetings = async (req, res) => {
  try {
    const teacherId = req.teacher?._id || req.teacher?.id || req.params?.teacherId;

    if (!teacherId) {
      return res.status(401).json({
        success: false,
        message: "Teacher authentication required",
      });
    }

    const meetings = await Meeting.find({
      teacher: teacherId,
    })
      .populate("student", "studentId firstName lastName")
      .populate("parent", "firstName lastName")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: meetings.length,
      meetings,
    });
  } catch (error) {
    console.error("Get teacher meetings error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch meetings",
    });
  }
};

/**
 * Update meeting status
 */
const updateMeeting = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, location, duration, notes, agreedActions, followUpDate } =
      req.body || {};

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Meeting ID is required",
      });
    }

    const meeting = await Meeting.findById(id);
    if (!meeting) {
      return res.status(404).json({
        success: false,
        message: "Meeting not found",
      });
    }

    const teacher = req.teacher || req.admin;
    if (teacher) {
      if (location !== undefined) meeting.location = location;
      if (duration !== undefined) meeting.duration = duration;
      if (notes !== undefined) meeting.additionalNotes = notes;
      if (agreedActions !== undefined) meeting.agreedActions = agreedActions;
      if (followUpDate !== undefined) {
        meeting.followUpDate = followUpDate ? new Date(followUpDate) : null;
      }
      if (status !== undefined) meeting.status = status;
    }

    if (status === "completed" && meeting.aiGeneratedSummary === "") {
      meeting.aiGeneratedSummary = `Meeting completed regarding: ${meeting.purpose}. Notes: ${
        notes || "No additional notes recorded."
      }`;
    }

    await meeting.save();

    return res.status(200).json({
      success: true,
      message: "Meeting updated successfully",
      meeting,
    });
  } catch (error) {
    console.error("Update meeting error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update meeting",
    });
  }
};

/**
 * Cancel meeting
 */
const cancelMeeting = async (req, res) => {
  try {
    const { id } = req.params;

    const meeting = await Meeting.findById(id);
    if (!meeting) {
      return res.status(404).json({
        success: false,
        message: "Meeting not found",
      });
    }

    meeting.status = "cancelled";
    await meeting.save();

    return res.status(200).json({
      success: true,
      message: "Meeting cancelled successfully",
      meeting,
    });
  } catch (error) {
    console.error("Cancel meeting error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to cancel meeting",
    });
  }
};

/**
 * Generate meeting summary using AI
 */
const generateMeetingSummary = async (req, res) => {
  try {
    const { id } = req.params;

    const meeting = await Meeting.findById(id)
      .populate("student", "firstName lastName studentId")
      .populate("teacher", "firstName lastName")
      .populate("parent", "firstName lastName");

    if (!meeting) {
      return res.status(404).json({
        success: false,
        message: "Meeting not found",
      });
    }

    const summary = {
      meetingId: meeting._id,
      studentInfo: {
        name: `${meeting.student?.firstName} ${meeting.student?.lastName}`,
        studentId: meeting.student?.studentId,
      },
      teacherInfo: {
        name: `${meeting.teacher?.firstName} ${meeting.teacher?.lastName}`,
      },
      parentInfo: {
        name: `${meeting.parent?.firstName} ${meeting.parent?.lastName}`,
      },
      discussedProblems:
        meeting.additionalNotes || "No specific issues discussed",
      parentConcerns: "General academic progress discussed",
      teacherSuggestions: meeting.purpose
        ? `Focus on ${meeting.purpose}`
        : "General academic improvement",
      agreedActions: meeting.agreedActions || "None recorded",
      responsiblePerson: ["teacher", "parent", "student"],
      followUpDate: meeting.followUpDate || meeting.meetingDate,
      summary: `Meeting with ${meeting.student?.firstName} regarding ${
        meeting.purpose
      } was conducted on ${meeting.meetingDate}. Actions: ${
        meeting.agreedActions || "To be determined"
      }.`,
    };

    meeting.aiGeneratedSummary = summary.summary;
    await meeting.save();

    return res.status(200).json({
      success: true,
      summary,
    });
  } catch (error) {
    console.error("Generate meeting summary error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to generate meeting summary",
    });
  }
};

module.exports = {
  requestMeeting,
  getStudentMeetings,
  getParentMeetings,
  getTeacherMeetings,
  updateMeeting,
  cancelMeeting,
  generateMeetingSummary,
};