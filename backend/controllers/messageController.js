const Message = require("../models/Message");
const Student = require("../models/Student");
const Teacher = require("../models/Teacher");
const Parent = require("../models/Parent");

/**
 * Send a message
 */
const sendMessage = async (req, res) => {
  try {
    const {
      receiver,
      studentId,
      receiverName,
      receiverRole,
      receiverModel,
      subject,
      content,
      messageType = "text",
      relatedStudent,
      relatedAssignment,
      relatedMeeting,
      translatedContent,
      targetLanguage,
    } = req.body;

    if (!content?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Message content is required.",
      });
    }

    // Resolve sender from protectTeacher, verifyParent, or authStudent
    let senderId = null;
    let senderModel = "";
    let senderRole = "";
    let senderName = "";
    let institutionCode = "";

    if (req.teacher) {
      senderId = req.teacher._id;
      senderModel = "Teacher";
      senderRole = "teacher";
      senderName = `${req.teacher.firstName || ""} ${req.teacher.lastName || ""}`.trim();
      institutionCode = req.teacher.institutionCode || "";
    } else if (req.parentId) {
      const parentDoc = await Parent.findById(req.parentId);
      if (!parentDoc) {
        return res.status(401).json({ success: false, message: "Parent account not found." });
      }
      senderId = parentDoc._id;
      senderModel = "Parent";
      senderRole = "parent";
      senderName = `${parentDoc.firstName || ""} ${parentDoc.lastName || ""}`.trim();
      institutionCode = parentDoc.institutionCode || "";
    } else if (req.user) {
      senderId = req.user._id || req.user.id;
      senderRole = req.user.role || "student";
      if (senderRole === "student") {
        const st = await Student.findById(senderId);
        senderModel = "Student";
        senderName = st ? `${st.firstName} ${st.lastName}`.trim() : "Student";
        institutionCode = st?.institutionCode || "";
      } else {
        senderModel = "Admin";
        senderName = req.user.name || "Admin";
      }
    } else {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    // Resolve receiver automatically for /to-student, /to-parent, /to-teacher
    let finalReceiverId = receiver;
    let finalReceiverName = receiverName;
    let finalReceiverRole = receiverRole;
    let finalReceiverModel = receiverModel;
    let finalRelatedStudent = relatedStudent || studentId || null;

    if (req.originalUrl.includes("/to-parent")) {
      const targetStudentId = studentId || receiver;
      const parent =
        (await Parent.findOne({ student: targetStudentId, status: "Active" })) ||
        (await Parent.findById(receiver));

      if (!parent) {
        return res.status(404).json({
          success: false,
          message: "No active parent account is linked to this student yet.",
        });
      }

      finalReceiverId = parent._id;
      finalReceiverModel = "Parent";
      finalReceiverRole = "parent";
      finalReceiverName = `${parent.firstName || ""} ${parent.lastName || ""}`.trim();
      finalRelatedStudent = targetStudentId || parent.student;
      if (!institutionCode) institutionCode = parent.institutionCode || "";
    } else if (req.originalUrl.includes("/to-student")) {
      const targetStudentId = studentId || receiver;
      const student = await Student.findById(targetStudentId);

      if (!student) {
        return res.status(404).json({
          success: false,
          message: "Student not found.",
        });
      }

      finalReceiverId = student._id;
      finalReceiverModel = "Student";
      finalReceiverRole = "student";
      finalReceiverName = `${student.firstName || ""} ${student.lastName || ""}`.trim();
      finalRelatedStudent = student._id;
      if (!institutionCode) institutionCode = student.institutionCode || "";
    } else if (req.originalUrl.includes("/to-teacher")) {
      const teacher = await Teacher.findById(receiver);
      if (!teacher) {
        return res.status(404).json({
          success: false,
          message: "Teacher not found.",
        });
      }
      finalReceiverId = teacher._id;
      finalReceiverModel = "Teacher";
      finalReceiverRole = "teacher";
      finalReceiverName = `${teacher.firstName || ""} ${teacher.lastName || ""}`.trim();
      if (!institutionCode) institutionCode = teacher.institutionCode || "";
    }

    const message = await Message.create({
      sender: senderId,
      senderModel,
      senderName: senderName || "User",
      senderRole,
      receiver: finalReceiverId,
      receiverName: finalReceiverName || "Recipient",
      receiverRole: finalReceiverRole || "student",
      receiverModel: finalReceiverModel || "Student",
      subject: subject || "",
      content: content.trim(),
      messageType,
      relatedStudent: finalRelatedStudent,
      relatedAssignment,
      relatedMeeting,
      translatedContent: translatedContent || "",
      targetLanguage: targetLanguage || "",
      institutionCode: String(institutionCode || "CCAI").toUpperCase(),
    });

    return res.status(201).json({
      success: true,
      message: "Message sent successfully",
      data: message,
    });
  } catch (error) {
    console.error("Send message error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to send message",
    });
  }
};

/**
 * Get messages for student
 */
const getStudentMessages = async (req, res) => {
  try {
    const studentId = req.user?.id || req.studentId || req.params?.studentId;

    if (!studentId) {
      return res.status(401).json({
        success: false,
        message: "Student authentication required",
      });
    }

    const messages = await Message.find({
      receiver: studentId,
      receiverRole: "student",
    }).sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: messages.length,
      messages,
    });
  } catch (error) {
    console.error("Get student messages error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch messages",
    });
  }
};

/**
 * Get messages for parent
 */
const getParentMessages = async (req, res) => {
  try {
    const parentId = req.parentId || req.user?.id || req.params?.parentId;

    if (!parentId) {
      return res.status(401).json({
        success: false,
        message: "Parent authentication required",
      });
    }

    const messages = await Message.find({
      $or: [
        { receiver: parentId, receiverRole: "parent" },
        { sender: parentId, senderRole: "parent" },
      ],
    }).sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: messages.length,
      messages,
    });
  } catch (error) {
    console.error("Get parent messages error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch messages",
    });
  }
};

/**
 * Get messages for teacher
 */
const getTeacherMessages = async (req, res) => {
  try {
    const teacherId = req.teacher?._id || req.teacher?.id || req.params?.id;

    if (!teacherId) {
      return res.status(401).json({
        success: false,
        message: "Teacher authentication required",
      });
    }

    const receivedRaw = await Message.find({
      receiver: teacherId,
      receiverRole: "teacher",
    })
      .sort({ createdAt: -1 })
      .lean();

    const sentRaw = await Message.find({
      sender: teacherId,
      senderRole: "teacher",
    })
      .sort({ createdAt: -1 })
      .lean();

    // Format sender object so TeacherMessages.js reads msg.sender.name & msg.sender.role cleanly
    const received = receivedRaw.map((msg) => ({
      ...msg,
      sender: {
        _id: msg.sender,
        name: msg.senderName,
        role: msg.senderRole,
      },
    }));

    const sent = sentRaw.map((msg) => ({
      ...msg,
      sender: {
        _id: msg.sender,
        name: msg.senderName,
        role: msg.senderRole,
      },
    }));

    return res.status(200).json({
      success: true,
      received,
      sent,
    });
  } catch (error) {
    console.error("Get teacher messages error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch messages",
    });
  }
};

/**
 * Mark message as read
 */
const markMessageAsRead = async (req, res) => {
  try {
    const { id } = req.params;

    const message = await Message.findById(id);
    if (!message) {
      return res.status(404).json({
        success: false,
        message: "Message not found",
      });
    }

    message.isRead = true;
    message.readAt = new Date();
    await message.save();

    return res.status(200).json({
      success: true,
      message: "Message marked as read",
    });
  } catch (error) {
    console.error("Mark message as read error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update message",
    });
  }
};

/**
 * Translate message content
 */
const translateMessage = async (req, res) => {
  try {
    const { id } = req.params;
    const { targetLanguage } = req.body;

    const message = await Message.findById(id);
    if (!message) {
      return res.status(404).json({
        success: false,
        message: "Message not found",
      });
    }

    message.translatedContent = `[Translated to ${targetLanguage}] ${message.content}`;
    message.targetLanguage = targetLanguage;
    await message.save();

    return res.status(200).json({
      success: true,
      message: "Translation completed",
      data: message,
    });
  } catch (error) {
    console.error("Translate message error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to translate message",
    });
  }
};

module.exports = {
  sendMessage,
  getStudentMessages,
  getParentMessages,
  getTeacherMessages,
  markMessageAsRead,
  translateMessage,
};