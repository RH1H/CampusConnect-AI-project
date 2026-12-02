const dbConnect = require('../backend/config/db');
const Attendance = require('../backend/models/Attendance');
const TeacherAssignment = require('../backend/models/TeacherAssignment');
const Teacher = require('../backend/models/Teacher');
const Student = require('../backend/models/Student');

(async () => {
  try {
    await dbConnect();
    // 1. Inspect indexes
    const indexes = await Attendance.collection.indexes();
    console.log(JSON.stringify({ check: 1, indexes }, null, 2));

    // 2. Duplicate {student, date}
    const duplicates = await Attendance.aggregate([
      { $group: { _id: { student: '$student', date: '$date' }, cnt: { $sum: 1 } } },
      { $match: { cnt: { $gt: 1 } } },
      { $project: { _id: 0, student: '$_id.student', date: '$_id.date', cnt: 1 } }
    ]);
    console.log(JSON.stringify({ check: 2, duplicateCount: duplicates.length, duplicates }, null, 2));

    // 3. Assignment matching preview (limit to 200 docs for speed)
    const cursor = Attendance.find({}).limit(200).cursor();
    let zero = 0, one = 0, many = 0, inspected = 0;
    for await (const att of cursor) {
      inspected++;
      const teacher = await Teacher.findById(att.teacher).lean();
      const student = await Student.findById(att.student).lean();
      if (!teacher || !student) { continue; }
      const query = {
        teacher: teacher._id,
        institutionCode: teacher.institutionCode,
        course: att.className,
        department: teacher.department,
        academicYear: student.academicYear,
        semester: student.semester,
        section: att.section
      };
      const matches = await TeacherAssignment.find(query).lean();
      if (matches.length === 0) zero++;
      else if (matches.length === 1) one++;
      else many++;
    }
    console.log(JSON.stringify({ check: 3, inspected, zeroMatch: zero, oneMatch: one, multipleMatch: many }, null, 2));
  } catch (err) {
    console.error('Error during checks:', err);
  } finally {
    process.exit();
  }
})();
