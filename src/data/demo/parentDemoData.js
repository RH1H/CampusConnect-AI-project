import {
  DEMO_INSTITUTION,
  DEMO_PARENT,
  DEMO_STUDENTS,
  DEMO_TEACHERS,
} from "./campusDemoData";
import {
  DEMO_STUDENT_ASSIGNMENTS,
  DEMO_STUDENT_ATTENDANCE_RECORDS,
  DEMO_STUDENT_RESULTS,
} from "./studentDemoData";

export const DEMO_PARENT_PROFILE = {
  ...DEMO_PARENT,
  id: DEMO_PARENT._id,
  relationship: "Father",
  institutionCode: DEMO_INSTITUTION.institutionCode,
  status: "Active",
  student: DEMO_STUDENTS[0], // Rahul Sharma (STU001)
  role: "parent",
};

export const DEMO_PARENT_STUDENT = DEMO_STUDENTS[0];

export const DEMO_PARENT_ATTENDANCE = {
  student: DEMO_STUDENTS[0],
  summary: {
    total: DEMO_STUDENT_ATTENDANCE_RECORDS.length,
    present: DEMO_STUDENT_ATTENDANCE_RECORDS.filter(
      (r) => r.status === "Present"
    ).length,
    absent: DEMO_STUDENT_ATTENDANCE_RECORDS.filter(
      (r) => r.status === "Absent"
    ).length,
    late: 0,
    attendanceRate: 87.5,
  },
  records: DEMO_STUDENT_ATTENDANCE_RECORDS.map((r, idx) => ({
    date: r.date,
    course: r.course,
    section: r.section,
    subject: r.subject,
    semester: r.semester,
    academicYear: r.academicYear,
    teacher: `${DEMO_TEACHERS[idx % DEMO_TEACHERS.length].firstName} ${
      DEMO_TEACHERS[idx % DEMO_TEACHERS.length].lastName
    }`,
    status: r.status,
    remarks: r.remarks,
  })),
};

export const DEMO_PARENT_ASSIGNMENTS = DEMO_STUDENT_ASSIGNMENTS;
export const DEMO_PARENT_RESULTS = DEMO_STUDENT_RESULTS;

export const DEMO_PARENT_MESSAGES = [
  {
    _id: "pmsg-1",
    subject: "Rahul's AVL Tree Assignment & Lab Progress",
    content:
      "Dear Mr. Sharma, Rahul is doing very well in Data Structures labs. Please remind him to submit the AVL Tree PDF report before Dec 4.",
    sender: DEMO_TEACHERS[1],
    senderName: "Dr. Vikram Nair",
    senderRole: "teacher",
    isRead: false,
    createdAt: "2026-11-30T09:15:00.000Z",
  },
  {
    _id: "pmsg-2",
    subject: "Discrete Mathematics Quiz Feedback",
    content:
      "Rahul scored 74% on Unit Quiz 1. Reviewing recurrence relation practice sheets at home will help boost his score above 85%.",
    sender: DEMO_TEACHERS[0],
    senderName: "Ms. Meera Johnson",
    senderRole: "teacher",
    isRead: true,
    createdAt: "2026-11-26T14:00:00.000Z",
  },
];

export const DEMO_PARENT_NOTIFICATIONS = [
  {
    _id: "pnotif-1",
    title: "New Assignment for Rahul: Binary Search Tree & AVL Rotations",
    message:
      "Dr. Vikram Nair posted an assignment in Data Structures & Algorithms due on Dec 4.",
    type: "assignment",
    priority: "high",
    isRead: false,
    createdAt: "2026-11-30T08:30:00.000Z",
  },
  {
    _id: "pnotif-2",
    title: "Graded Assessment: Pipelining Case Study",
    message:
      "Rahul scored 88 / 100 (Grade A) in Computer Organization & Architecture.",
    type: "result",
    priority: "medium",
    isRead: false,
    createdAt: "2026-11-29T16:15:00.000Z",
  },
  {
    _id: "pnotif-3",
    title: "Attendance Alert: Nov 26 Absent",
    message:
      "Rahul was marked Absent in Computer Organization & Architecture on Nov 26.",
    type: "attendance",
    priority: "low",
    isRead: true,
    createdAt: "2026-11-26T12:00:00.000Z",
  },
];

export const DEMO_PARENT_MEETINGS = [
  {
    _id: "meet-1",
    title: "Mid-Semester Academic Progress Review",
    teacherName: "Ms. Meera Johnson",
    subject: "Discrete Mathematics",
    date: "2026-12-05",
    time: "04:00 PM - 04:30 PM",
    mode: "Online (Video Call)",
    status: "Scheduled",
    notes: "Review Quiz 1 feedback and semester attendance targets.",
  },
  {
    _id: "meet-2",
    title: "OOP Mini-Project Showcase",
    teacherName: "Prof. Rohan Desai",
    subject: "Object-Oriented Programming",
    date: "2026-11-20",
    time: "03:30 PM - 04:00 PM",
    mode: "In-Person · Block C",
    status: "Completed",
    notes: "Discussed strong UML modeling and A+ project performance.",
  },
];

export const DEMO_PARENT_TEACHERS = DEMO_TEACHERS;
