const Teacher = require("../models/Teacher");
const TeacherAssignment = require("../models/TeacherAssignment");
const Student = require("../models/Student");
const Subject = require("../models/Subject");

const exactRegex = (value) =>
  new RegExp(
    `^${String(value ?? "")
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
    "i"
  );

// Helper: find all active students enrolled for a teacher assignment
const findStudentsForAssignment = async (assignment) => {
  const subjects = await Subject.find({
    institutionCode: exactRegex(assignment.institutionCode),
    course: exactRegex(assignment.course),
    academicYear: exactRegex(assignment.academicYear),
    semester: exactRegex(assignment.semester),
    status: "Active",
  })
    .select("_id name code subjectType")
    .lean();

  const matchingSubjects = subjects.filter(
    (subject) =>
      subject.name.trim().toLowerCase() ===
      assignment.subject.trim().toLowerCase()
  );

  const subjectIds = matchingSubjects.map((subject) => subject._id);
  const isElective = matchingSubjects.some(
    (subject) => subject.subjectType === "Elective"
  );

  const query = {
    institutionCode: exactRegex(assignment.institutionCode),
    course: exactRegex(assignment.course),
    academicYear: exactRegex(assignment.academicYear),
    semester: exactRegex(assignment.semester),
    section: exactRegex(assignment.section),
    status: "Active",
  };

  if (isElective && subjectIds.length > 0) {
    query.selectedSubjects = { $in: subjectIds };
  } else if (subjectIds.length > 0 && assignment.department) {
    query.$or = [
      { selectedSubjects: { $in: subjectIds } },
      { department: exactRegex(assignment.department) },
    ];
  } else if (subjectIds.length > 0) {
    query.selectedSubjects = { $in: subjectIds };
  } else if (assignment.department) {
    query.department = exactRegex(assignment.department);
  }

  return Student.find(query).select("_id studentId firstName lastName").lean();
};

// ===================================
// GET ACTIVE TEACHERS
// ===================================
const getActiveTeachers = async (req, res) => {
  try {
    const teachers = await Teacher.find({ status: "Active" })
      .select(
        "teacherId firstName lastName email institutionCode department subjects"
      )
      .sort({ firstName: 1 });

    return res.status(200).json({
      success: true,
      total: teachers.length,
      teachers,
    });
  } catch (error) {
    console.error("Get active teachers error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve active teachers",
    });
  }
};

// ===================================
// CREATE TEACHER ASSIGNMENT
// ===================================
const createAssignment = async (req, res) => {
  try {
    const {
      teacherId,
      institutionCode,
      course,
      department,
      academicYear,
      semester,
      section,
      subject,
    } = req.body;

    if (
      !teacherId ||
      !institutionCode ||
      !course ||
      !department ||
      !academicYear ||
      !semester ||
      !section ||
      !subject
    ) {
      return res.status(400).json({
        success: false,
        message: "All assignment fields are required",
      });
    }

    // Find an active teacher in the same institution.
    const teacher = await Teacher.findOne({
      teacherId: teacherId.trim(),
      institutionCode: exactRegex(institutionCode),
      status: "Active",
    });

    if (!teacher) {
      return res.status(404).json({
        success: false,
        message: "Active teacher not found",
      });
    }

    // Teacher must be registered to teach this subject.
    const subjectExists = (teacher.subjects || []).some(
      (item) =>
        item.trim().toLowerCase() === subject.trim().toLowerCase()
    );

    if (!subjectExists) {
      return res.status(400).json({
        success: false,
        message: "Subject is not registered for this teacher",
      });
    }

    // Check for duplicate assignment.
    const existingAssignment = await TeacherAssignment.findOne({
      teacher: teacher._id,
      institutionCode: exactRegex(institutionCode),
      course: course.trim(),
      academicYear: academicYear.trim(),
      semester: semester.trim(),
      section: section.trim(),
      subject: subject.trim(),
    });

    if (existingAssignment) {
      return res.status(409).json({
        success: false,
        message: "This assignment already exists",
      });
    }

    const assignment = await TeacherAssignment.create({
      teacher: teacher._id,
      institutionCode: institutionCode.trim().toUpperCase(),
      course: course.trim(),
      department: department.trim(),
      academicYear: academicYear.trim(),
      semester: semester.trim(),
      section: section.trim(),
      subject: subject.trim(),
      status: "Active",
    });

    return res.status(201).json({
      success: true,
      message: "Teacher assigned successfully",
      assignment,
    });
  } catch (error) {
    console.error("Create teacher assignment error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This assignment already exists",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to create teacher assignment",
    });
  }
};

// ===================================
// GET ALL TEACHER ASSIGNMENTS
// ===================================
const getAssignments = async (req, res) => {
  try {
    const assignments = await TeacherAssignment.find()
      .populate(
        "teacher",
        "teacherId firstName lastName email department subjects"
      )
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      total: assignments.length,
      assignments,
    });
  } catch (error) {
    console.error("Get teacher assignments error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve teacher assignments",
    });
  }
};

// ===================================
// GET LOGGED-IN TEACHER ASSIGNMENTS (WITH STUDENT COUNTS)
// ===================================
const getMyAssignments = async (req, res) => {
  try {
    const assignments = await TeacherAssignment.find({
      teacher: req.teacher._id,
      status: "Active",
    })
      .sort({ createdAt: -1 })
      .lean();

    const uniqueStudentIds = new Set();

    const enrichedAssignments = await Promise.all(
      assignments.map(async (assignment) => {
        const students = await findStudentsForAssignment(assignment);
        students.forEach((student) =>
          uniqueStudentIds.add(student._id.toString())
        );

        return {
          ...assignment,
          studentCount: students.length,
          studentsCount: students.length,
          totalStudents: students.length,
        };
      })
    );

    return res.status(200).json({
      success: true,
      total: enrichedAssignments.length,
      totalStudents: uniqueStudentIds.size,
      assignments: enrichedAssignments,
    });
  } catch (error) {
    console.error("Get my assignments error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve your assignments",
    });
  }
};

// ===================================
// GET TEACHER'S ASSIGNED CLASSES FOR ASSIGNMENT CREATION
// ===================================
const getTeacherAssignedClasses = async (req, res) => {
  try {
    const assignments = await TeacherAssignment.find({
      teacher: req.teacher._id,
      status: "Active",
    })
      .sort({ course: 1, section: 1, subject: 1 })
      .lean();

    const grouped = {};

    for (const assignment of assignments) {
      const students = await findStudentsForAssignment(assignment);
      const key = `${assignment.course}-${assignment.department}-${assignment.academicYear}-${assignment.semester}-${assignment.section}`;

      if (!grouped[key]) {
        grouped[key] = {
          course: assignment.course,
          section: assignment.section,
          academicYear: assignment.academicYear,
          semester: assignment.semester,
          department: assignment.department,
          institutionCode: assignment.institutionCode,
          studentCount: students.length,
          subjects: [],
        };
      } else {
        grouped[key].studentCount = Math.max(
          grouped[key].studentCount,
          students.length
        );
      }

      grouped[key].subjects.push({
        subject: assignment.subject,
        _id: assignment._id,
        studentCount: students.length,
      });
    }

    const classes = Object.values(grouped).map((group) => ({
      ...group,
      subjects: [
        ...new Map(group.subjects.map((s) => [s.subject, s])).values(),
      ],
    }));

    return res.status(200).json({
      success: true,
      total: classes.length,
      classes,
    });
  } catch (error) {
    console.error("Get teacher assigned classes error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve assigned classes",
    });
  }
};

module.exports = {
  getActiveTeachers,
  createAssignment,
  getAssignments,
  getMyAssignments,
  getTeacherAssignedClasses,
};