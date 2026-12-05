const mongoose = require("mongoose");
const AcademicEvent = require("../models/AcademicEvent");
const Student = require("../models/Student");
const Parent = require("../models/Parent");
const notificationService = require("../services/notificationService");

// =====================================
// HELPER FUNCTIONS
// =====================================

const escapeRegex = (val) =>
  String(val ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const exactRegex = (val) =>
  new RegExp(`^${escapeRegex(String(val ?? "").trim())}$`, "i");

const getAdminId = (req) =>
  req.user?.id ||
  req.user?._id ||
  req.admin?.id ||
  req.admin?._id;

// =====================================
// ADMIN CONTROLLERS
// =====================================

const createAcademicEvent = async (req, res) => {
  try {
    const {
      title,
      description,
      category,
      institutionCode,
      course,
      department,
      academicYear,
      semester,
      section,
      startDate,
      endDate,
      allDay,
      venue,
      targetAudience,
      status,
    } = req.body;

    if (
      !title?.trim() ||
      !category ||
      !startDate ||
      !endDate ||
      !institutionCode?.trim()
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Title, category, institution, start date, and end date are required.",
      });
    }

    const adminId = getAdminId(req);

    const event = await AcademicEvent.create({
      title: title.trim(),
      description: description?.trim() || "",
      category,
      institutionCode: institutionCode.trim().toUpperCase(),
      course: course?.trim() || "",
      department: department?.trim() || "",
      academicYear: academicYear?.trim() || "",
      semester: semester?.trim() || "",
      section: section?.trim() || "",
      startDate: new Date(startDate),
      endDate: new Date(endDate),
      allDay: Boolean(allDay),
      venue: venue?.trim() || "Campus / Virtual",
      targetAudience: targetAudience || "All",
      status: status || "Published",
      createdBy: adminId,
    });

    if (event.status === "Published") {
      notificationService
        .sendAcademicEventNotifications(event, adminId)
        .catch(console.error);
    }

    return res.status(201).json({
      success: true,
      message: "Academic event created successfully.",
      event,
    });
  } catch (error) {
    console.error("Create Academic Event Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message || "Failed to create academic event.",
    });
  }
};

// =====================================
// UPDATE ACADEMIC EVENT
// =====================================

const updateAcademicEvent = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid event ID.",
      });
    }

    const event = await AcademicEvent.findById(id);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found.",
      });
    }

    const previousStatus = event.status;

    const allowedFields = [
      "title",
      "description",
      "category",
      "institutionCode",
      "course",
      "department",
      "academicYear",
      "semester",
      "section",
      "allDay",
      "venue",
      "targetAudience",
      "status",
    ];

    for (const field of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(req.body, field)) {
        event[field] =
          typeof req.body[field] === "string"
            ? req.body[field].trim()
            : req.body[field];
      }
    }

    if (Object.prototype.hasOwnProperty.call(req.body, "institutionCode")) {
      event.institutionCode = String(req.body.institutionCode || "")
        .trim()
        .toUpperCase();
    }

    if (req.body.startDate) {
      const parsedStart = new Date(req.body.startDate);
      if (Number.isNaN(parsedStart.getTime())) {
        return res.status(400).json({
          success: false,
          message: "Invalid start date.",
        });
      }
      event.startDate = parsedStart;
    }

    if (req.body.endDate) {
      const parsedEnd = new Date(req.body.endDate);
      if (Number.isNaN(parsedEnd.getTime())) {
        return res.status(400).json({
          success: false,
          message: "Invalid end date.",
        });
      }
      event.endDate = parsedEnd;
    }

    await event.save();

    if (previousStatus !== "Published" && event.status === "Published") {
      notificationService
        .sendAcademicEventNotifications(event, getAdminId(req))
        .catch(console.error);
    }

    return res.status(200).json({
      success: true,
      message: "Academic event updated successfully.",
      event,
    });
  } catch (error) {
    console.error("Update Academic Event Error:", error);

    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to update academic event.",
    });
  }
};

// =====================================
// DELETE ACADEMIC EVENT
// =====================================

const deleteAcademicEvent = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid event ID.",
      });
    }

    const event = await AcademicEvent.findByIdAndDelete(id);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Academic event deleted successfully.",
    });
  } catch (error) {
    console.error("Delete Academic Event Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete academic event.",
    });
  }
};

// =====================================
// GET ADMIN ACADEMIC EVENTS
// =====================================

const getAdminEvents = async (req, res) => {
  try {
    const {
      institutionCode,
      category,
      course,
      academicYear,
      semester,
      section,
      month,
      year,
    } = req.query;

    const filter = {};

    if (institutionCode?.trim()) {
      filter.institutionCode = exactRegex(institutionCode);
    }

    if (category && category !== "all") {
      filter.category = category;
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

    if (year && month) {
      const start = new Date(Number(year), Number(month) - 1, 1);
      const end = new Date(Number(year), Number(month), 0, 23, 59, 59, 999);

      filter.startDate = { $lte: end };
      filter.endDate = { $gte: start };
    }

    const events = await AcademicEvent.find(filter)
      .sort({ startDate: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: events.length,
      events,
    });
  } catch (error) {
    console.error("Get Admin Events Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load academic events.",
    });
  }
};

// =====================================
// TEACHER CALENDAR CONTROLLER
// =====================================

const getTeacherCalendarEvents = async (req, res) => {
  try {
    const teacher = req.teacher;
    const { month, year, category } = req.query;

    const filter = {
      institutionCode: exactRegex(teacher.institutionCode),
      status: "Published",
      $or: [
        {
          targetAudience: {
            $in: ["All", "Teachers"],
          },
        },
        {
          category: "Holiday",
          course: "",
        },
      ],
    };

    if (category && category !== "all") {
      filter.category = category;
    }

    if (year && month) {
      const start = new Date(Number(year), Number(month) - 1, 1);
      const end = new Date(Number(year), Number(month), 0, 23, 59, 59, 999);

      filter.startDate = { $lte: end };
      filter.endDate = { $gte: start };
    }

    const events = await AcademicEvent.find(filter)
      .sort({ startDate: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: events.length,
      events,
    });
  } catch (error) {
    console.error("Teacher Calendar Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve calendar.",
    });
  }
};

// =====================================
// STUDENT CALENDAR CONTROLLER
// =====================================

const getStudentCalendarEvents = async (req, res) => {
  try {
    const student = await Student.findById(req.user.id).lean();

    if (!student || student.status !== "Active") {
      return res.status(403).json({
        success: false,
        message: "Active student account required.",
      });
    }

    const { month, year, category } = req.query;

    const filter = {
      institutionCode: exactRegex(student.institutionCode),
      status: "Published",
      $or: [
        {
          targetAudience: {
            $in: ["All", "Students"],
          },
          course: "",
        },
        {
          targetAudience: {
            $in: ["All", "Students", "Class"],
          },
          course: exactRegex(student.course),
          academicYear: exactRegex(student.academicYear),
          semester: exactRegex(student.semester),
          section: {
            $in: ["", exactRegex(student.section)],
          },
        },
      ],
    };

    if (category && category !== "all") {
      filter.category = category;
    }

    if (year && month) {
      const start = new Date(Number(year), Number(month) - 1, 1);
      const end = new Date(Number(year), Number(month), 0, 23, 59, 59, 999);

      filter.startDate = { $lte: end };
      filter.endDate = { $gte: start };
    }

    const events = await AcademicEvent.find(filter)
      .sort({ startDate: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: events.length,
      events,
    });
  } catch (error) {
    console.error("Student Calendar Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve calendar.",
    });
  }
};

// =====================================
// PARENT CALENDAR CONTROLLER
// =====================================

const getParentCalendarEvents = async (req, res) => {
  try {
    const parent = await Parent.findById(req.parentId).lean();

    if (!parent || parent.status !== "Active" || !parent.student) {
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

    const { month, year, category } = req.query;

    const filter = {
      institutionCode: exactRegex(student.institutionCode),
      status: "Published",
      $or: [
        {
          targetAudience: {
            $in: ["All", "Parents", "Students"],
          },
          course: "",
        },
        {
          targetAudience: {
            $in: ["All", "Parents", "Students", "Class"],
          },
          course: exactRegex(student.course),
          academicYear: exactRegex(student.academicYear),
          semester: exactRegex(student.semester),
          section: {
            $in: ["", exactRegex(student.section)],
          },
        },
      ],
    };

    if (category && category !== "all") {
      filter.category = category;
    }

    if (year && month) {
      const start = new Date(Number(year), Number(month) - 1, 1);
      const end = new Date(Number(year), Number(month), 0, 23, 59, 59, 999);

      filter.startDate = { $lte: end };
      filter.endDate = { $gte: start };
    }

    const events = await AcademicEvent.find(filter)
      .sort({ startDate: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: events.length,
      events,
      student: {
        firstName: student.firstName,
        lastName: student.lastName,
        course: student.course,
        section: student.section,
      },
    });
  } catch (error) {
    console.error("Parent Calendar Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve calendar.",
    });
  }
};

// =====================================
// EXPORT CONTROLLERS
// =====================================

module.exports = {
  createAcademicEvent,
  updateAcademicEvent,
  deleteAcademicEvent,
  getAdminEvents,
  getTeacherCalendarEvents,
  getStudentCalendarEvents,
  getParentCalendarEvents,
};