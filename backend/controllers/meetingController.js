const Meeting = require("../models/Meeting");
const Student = require("../models/Student");
const Teacher = require("../models/Teacher");
const Parent = require("../models/Parent");
const aiService = require("../services/aiService");

/**
 * Request parent-teacher meeting
 */
const requestMeeting = async (req, res) => {
  try {
    const { studentId } = req.params;
    const { meetingDate, meetingTime, duration, purpose, additionalNotes } = req.body;
    const requester = req.user || req.teacher || req.parent;

    if (!studentId) {
      return res.status(400).json({
        success: false,
        message: "Student ID is required",
      });
    }

    const student = await Student.findById(studentId);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student not found",
      });
    }

    let teacher = null;
    let parent = null;

    if (requester.role === "teacher" || requester.role === "teacher") {
      teacher = await Teacher.findById(requester.id || requester._id);
    }

    if (requester.role === "parent" || requester.role === "parent") {
      parent = await Parent.findById(requester.id || requester._id);
    }

    // If teacher requesting, find the parent
    if (teacher && !parent) {
      const studentWithParent = await Student.findById(studentId).populate("parent");
      parent = studentWithParent?.parent;
    }

    // If parent requesting, find the teacher
    if (parent && !teacher) {
      // Find teacher assigned to student
      const TeacherAssignment = require("../models/TeacherAssignment");
      const assignment = await TeacherAssignment.findOne({
        subject: { $in: student.selectedSubjects || [] },
      });
      if (assignment) {
        teacher = await Teacher.findById(assignment.teacher);
      }
    }

    if (!teacher) {
      return res.status(400).json({
        success: false,
        message: "No teacher found for this student",
      });
    }

    const meeting = await Meeting.create({
      student: studentId,
      studentId: student.studentId,
      teacher: teacher._id,
      teacherId: teacher.teacherId,
      parent: parent?._id,
      parentId: parent?.parentId || parent?.id,
      institutionCode: student.institutionCode,
      meetingDate: new Date(meetingDate),
      meetingTime: meetingTime || "",
      duration: duration || 30,
      purpose: purpose || "other",
      additionalNotes: additionalNotes || "",
      status: "requested",
      requestedBy: requester.role === "teacher" ? "teacher" : "parent",
    });

    return res.status(201).json({
      success: true,
      message: "Meeting request submitted successfully",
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
 * Get teacher's meetings
 */
const getTeacherMeetings = async (req, res) => {
  try {
    const teacherId = req.teacher?.id || req.params?.teacherId;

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
    const { status, location, duration, notes } = req.body;
    const requester = req.user || req.teacher || req.parent;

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

    // Only teacher or admin can update
    const teacher = req.teacher || req.admin;
    if (teacher) {
      meeting.location = location || meeting.location;
      meeting.duration = duration || meeting.duration;
      meeting.notes = notes || meeting.notes;
      meeting.status = status || meeting.status;
    }

    await meeting.save();

    // Generate AI summary if meeting is completed
    if (status === "completed" && meeting.aiGeneratedSummary === "") {
      // In production, call AI service to generate summary
      meeting.aiGeneratedSummary = `Meeting completed regarding: ${meeting.purpose}. Notes: ${notes || "No additional notes recorded."}`;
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

    // In demo mode, generate basic summary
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
      discussedProblems: meeting.additionalNotes || "No specific issues discussed",
      parentConcerns: "General academic progress discussed",
      teacherSuggestions: meeting.purpose ? `Focus on ${meeting.purpose}` : "General academic improvement",
      agreedActions: meeting.agreedActions || "None recorded",
      responsiblePerson: ["teacher", "parent", "student"],
      followUpDate: meeting.followUpDate || meeting.meetingDate,
      summary: `Meeting with ${meeting.student?.firstName} regarding ${meeting.purpose} was conducted on ${meeting.meetingDate}. Actions: ${meeting.agreedActions || "To be determined"}.`,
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
  getTeacherMeetings,
  updateMeeting,
  cancelMeeting,
  generateMeetingSummary,
};