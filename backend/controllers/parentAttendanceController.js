
const Parent = require("../models/Parent");
const Attendance = require("../models/Attendance");

const getParentAttendance = async (req, res) => {
  try {
    // Find the parent associated with the authenticated JWT.
    const parent = await Parent.findOne({
      _id: req.parentId,
      status: "Active",
    }).select("student institutionCode");

    if (!parent) {
      return res.status(404).json({
        success: false,
        message: "Parent account not found or inactive.",
      });
    }

    // Find the linked student.
    const student = await require("../models/Student")
      .findOne({
        _id: parent.student,
        institutionCode: parent.institutionCode,
      })
      .select(
        "studentId firstName lastName course department academicYear semester section"
      );

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Linked student not found.",
      });
    }

    // Optional date filters.
    const { startDate, endDate } = req.query;

    const attendanceFilter = {
      institutionCode: parent.institutionCode,
      "records.student": student._id,
    };

    if (startDate || endDate) {
      attendanceFilter.date = {};

      if (startDate) {
        attendanceFilter.date.$gte = startDate;
      }

      if (endDate) {
        attendanceFilter.date.$lte = endDate;
      }
    }

    const attendanceDocuments = await Attendance.find(
      attendanceFilter
    )
      .populate("teacher", "firstName lastName teacherId")
      .populate("assignment", "subject academicYear semester section")
      .sort({ date: -1 });

    const records = [];

    attendanceDocuments.forEach((document) => {
      const studentRecord = document.records.find(
        (record) =>
          record.student &&
          record.student.toString() === student._id.toString()
      );

      if (studentRecord) {
        records.push({
          date: document.date,
          course: document.course,
          section: document.section,
          subject: document.assignment?.subject || "N/A",
          semester: document.assignment?.semester || "",
          academicYear: document.assignment?.academicYear || "",
          teacher: document.teacher
            ? `${document.teacher.firstName || ""} ${
                document.teacher.lastName || ""
              }`.trim()
            : "N/A",
          status: studentRecord.status,
          remarks: studentRecord.remarks,
        });
      }
    });

    const total = records.length;

    const present = records.filter(
      (record) => record.status === "Present"
    ).length;

    const absent = records.filter(
      (record) => record.status === "Absent"
    ).length;

    const late = records.filter(
      (record) => record.status === "Late"
    ).length;

    const attendanceRate =
      total === 0
        ? 0
        : Number(
            (((present + late) / total) * 100).toFixed(2)
          );

    return res.status(200).json({
      success: true,
      student,
      summary: {
        total,
        present,
        absent,
        late,
        attendanceRate,
      },
      records,
    });
  } catch (error) {
    console.error("Parent attendance error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve parent attendance.",
    });
  }
};

module.exports = {
  getParentAttendance,
};
