import {
  DEMO_INSTITUTION,
  DEMO_PARENT,
  DEMO_STUDENTS,
  DEMO_SUBJECTS,
  DEMO_TEACHERS,
} from "./campusDemoData";

export const DEMO_TEACHER_PROFILE = {
  ...DEMO_TEACHERS[1], // Dr. Vikram Nair (TCH102)
  mobile: "9876509876",
  dateOfBirth: "1986-04-14",
  gender: "Male",
  qualification: "Ph.D",
  institutionCode: DEMO_INSTITUTION.institutionCode,
  subjects: [
    "Data Structures & Algorithms",
    "Data Structures Lab",
    "Artificial Intelligence Foundations",
  ],
  role: "teacher",
};

export const DEMO_TEACHER_ASSIGNED_CLASSES = [
  {
    _id: "ta-cs301",
    institutionCode: DEMO_INSTITUTION.institutionCode,
    course: DEMO_INSTITUTION.course,
    department: DEMO_INSTITUTION.department,
    academicYear: DEMO_INSTITUTION.academicYear,
    semester: DEMO_INSTITUTION.semester,
    section: DEMO_INSTITUTION.section,
    subject: "Data Structures & Algorithms",
    status: "Active",
  },
  {
    _id: "ta-cs311",
    institutionCode: DEMO_INSTITUTION.institutionCode,
    course: DEMO_INSTITUTION.course,
    department: DEMO_INSTITUTION.department,
    academicYear: DEMO_INSTITUTION.academicYear,
    semester: DEMO_INSTITUTION.semester,
    section: DEMO_INSTITUTION.section,
    subject: "Data Structures Lab",
    status: "Active",
  },
  {
    _id: "ta-cs321",
    institutionCode: DEMO_INSTITUTION.institutionCode,
    course: DEMO_INSTITUTION.course,
    department: DEMO_INSTITUTION.department,
    academicYear: DEMO_INSTITUTION.academicYear,
    semester: DEMO_INSTITUTION.semester,
    section: DEMO_INSTITUTION.section,
    subject: "Artificial Intelligence Foundations",
    status: "Active",
  },
];

export const DEMO_TEACHER_STUDENTS = DEMO_STUDENTS.map((student, idx) => ({
  ...student,
  enrolledSubjects: [
    DEMO_SUBJECTS[0],
    DEMO_SUBJECTS[1],
    DEMO_SUBJECTS[4],
    DEMO_SUBJECTS[7],
  ],
  attendanceRate: idx === 0 ? 87.5 : idx === 1 ? 72.0 : 92.5,
  avgGrade: idx === 0 ? 84.0 : idx === 1 ? 68.5 : 89.0,
  pendingAssignments: idx === 0 ? 1 : idx === 1 ? 3 : 0,
}));

export const DEMO_TEACHER_ASSIGNMENTS = [
  {
    _id: "demo-asg-1",
    title: "Binary Search Tree & AVL Rotations Implementation",
    description:
      "Implement insertion, deletion, and height-balancing rotations for AVL trees.",
    instructions: "Submit PDF report with time complexity analysis.",
    subject: "Data Structures & Algorithms",
    course: DEMO_INSTITUTION.course,
    section: DEMO_INSTITUTION.section,
    academicYear: DEMO_INSTITUTION.academicYear,
    semester: DEMO_INSTITUTION.semester,
    maxMarks: 100,
    submissionDeadline: "2026-12-04T23:59:00.000Z",
    status: "Active",
    createdAt: "2026-11-22T09:00:00.000Z",
  },
  {
    _id: "demo-asg-5",
    title: "Graph BFS & Shortest Path Lab Evaluation",
    description: "Dijkstra and BFS implementation on weighted campus network.",
    instructions: "Upload source code and sample test run screenshots.",
    subject: "Data Structures Lab",
    course: DEMO_INSTITUTION.course,
    section: DEMO_INSTITUTION.section,
    academicYear: DEMO_INSTITUTION.academicYear,
    semester: DEMO_INSTITUTION.semester,
    maxMarks: 50,
    submissionDeadline: "2026-11-29T18:00:00.000Z",
    status: "Reviewed",
    createdAt: "2026-11-15T10:00:00.000Z",
  },
  {
    _id: "demo-asg-6",
    title: "A* Search Heuristic Analysis",
    description: "Compare Manhattan vs Euclidean heuristics on 8-puzzle.",
    instructions: "Include node expansion counts.",
    subject: "Artificial Intelligence Foundations",
    course: DEMO_INSTITUTION.course,
    section: DEMO_INSTITUTION.section,
    academicYear: DEMO_INSTITUTION.academicYear,
    semester: DEMO_INSTITUTION.semester,
    maxMarks: 100,
    submissionDeadline: "2026-12-08T23:59:00.000Z",
    status: "Active",
    createdAt: "2026-11-25T11:00:00.000Z",
  },
];

export const DEMO_TEACHER_ATTENDANCE_BY_CLASS = {
  "ta-cs301": {
    isLocked: false,
    records: [
      {
        student: DEMO_STUDENTS[0],
        status: "Present",
        remarks: "Participated in graph traversal lab",
      },
      {
        student: DEMO_STUDENTS[1],
        status: "Absent",
        remarks: "Notified prior leave",
      },
      {
        student: DEMO_STUDENTS[2],
        status: "Present",
        remarks: "",
      },
    ],
  },
  "ta-cs311": {
    isLocked: true,
    records: [
      { student: DEMO_STUDENTS[0], status: "Present", remarks: "" },
      { student: DEMO_STUDENTS[1], status: "Present", remarks: "" },
      { student: DEMO_STUDENTS[2], status: "Present", remarks: "" },
    ],
  },
  "ta-cs321": {
    isLocked: false,
    records: [
      { student: DEMO_STUDENTS[0], status: "Present", remarks: "" },
      { student: DEMO_STUDENTS[1], status: "Present", remarks: "" },
      { student: DEMO_STUDENTS[2], status: "Present", remarks: "" },
    ],
  },
};

export const DEMO_TEACHER_TIMETABLE = [
  {
    id: "tt-t1",
    day: "Monday",
    time: "09:00 AM - 10:00 AM",
    subject: "Data Structures & Algorithms",
    course: DEMO_INSTITUTION.course,
    section: DEMO_INSTITUTION.section,
    room: "Block C · Room 304",
  },
  {
    id: "tt-t2",
    day: "Tuesday",
    time: "10:15 AM - 11:45 AM",
    subject: "Data Structures Lab",
    course: DEMO_INSTITUTION.course,
    section: DEMO_INSTITUTION.section,
    room: "CS Lab 1",
  },
  {
    id: "tt-t3",
    day: "Wednesday",
    time: "11:30 AM - 12:30 PM",
    subject: "Artificial Intelligence Foundations",
    course: DEMO_INSTITUTION.course,
    section: DEMO_INSTITUTION.section,
    room: "Block C · Room 301",
  },
  {
    id: "tt-t4",
    day: "Thursday",
    time: "10:15 AM - 11:15 AM",
    subject: "Data Structures & Algorithms",
    course: DEMO_INSTITUTION.course,
    section: DEMO_INSTITUTION.section,
    room: "Block C · Room 304",
  },
  {
    id: "tt-t5",
    day: "Friday",
    time: "02:00 PM - 03:00 PM",
    subject: "Artificial Intelligence Foundations",
    course: DEMO_INSTITUTION.course,
    section: DEMO_INSTITUTION.section,
    room: "Seminar Hall 2",
  },
];

export const DEMO_TEACHER_ANNOUNCEMENTS = [
  {
    _id: "ann-1",
    title: "AVL Tree Lab Evaluation Schedule",
    description:
      "Lab evaluations for Section A will be conducted on Thursday during the 10:15 AM lab slot.",
    date: "2026-11-30",
    createdAt: "2026-11-30T08:00:00.000Z",
  },
  {
    _id: "ann-2",
    title: "Mid-Semester Project Proposal Submission",
    description:
      "Submit your 1-page AI Foundations mini-project abstract by Friday 5:00 PM.",
    date: "2026-11-28",
    createdAt: "2026-11-28T11:30:00.000Z",
  },
];

export const DEMO_TEACHER_MESSAGES = [
  {
    _id: "tmsg-1",
    sender: {
      _id: DEMO_PARENT._id,
      name: `${DEMO_PARENT.firstName} ${DEMO_PARENT.lastName} (Parent of Rahul Sharma)`,
      role: "parent",
    },
    subject: "Rahul's Upcoming AVL Assignment",
    content:
      "Hello Dr. Nair, Rahul wanted to confirm if C++ STL containers are allowed in the AVL tree lab submission.",
    isRead: false,
    createdAt: "2026-11-30T09:15:00.000Z",
  },
  {
    _id: "tmsg-2",
    sender: {
      _id: DEMO_STUDENTS[1]._id,
      name: `${DEMO_STUDENTS[1].firstName} ${DEMO_STUDENTS[1].lastName}`,
      role: "student",
    },
    subject: "Leave Note for Nov 26 Lecture",
    content:
      "Sir, I missed Wednesday's lecture due to a dental appointment. I have collected the notes from Rahul.",
    isRead: true,
    createdAt: "2026-11-27T14:20:00.000Z",
  },
];

export const DEMO_TEACHER_RISK_ASSESSMENTS = [
  {
    _id: "risk-2",
    student: DEMO_STUDENTS[1], // Priya Patel (STU002)
    riskLevel: "medium",
    riskScore: 0.55,
    reasons: [
      { category: "attendance", description: "Attendance dipped to 72.0%" },
      { category: "assignments", description: "3 pending assignments" },
    ],
    latestAttendancePercentage: 72,
    avgGrade: 68.5,
    pendingAssignments: 3,
    recommendations: [
      {
        priority: "high",
        responsible: "teacher",
        action: "Schedule a 15-minute check-in on pending lab submissions.",
      },
      {
        priority: "medium",
        responsible: "parent",
        action: "Monitor weekly attendance consistency above 75%.",
      },
    ],
  },
  {
    _id: "risk-1",
    student: DEMO_STUDENTS[0], // Rahul Sharma (STU001)
    riskLevel: "low",
    riskScore: 0.18,
    reasons: [],
    latestAttendancePercentage: 87.5,
    avgGrade: 84,
    pendingAssignments: 1,
    recommendations: [
      {
        priority: "low",
        responsible: "student",
        action: "Complete upcoming AVL Tree implementation before Dec 4.",
      },
    ],
  },
  {
    _id: "risk-3",
    student: DEMO_STUDENTS[2], // Arjun Kumar (STU003)
    riskLevel: "low",
    riskScore: 0.12,
    reasons: [],
    latestAttendancePercentage: 92.5,
    avgGrade: 89,
    pendingAssignments: 0,
    recommendations: [],
  },
];
