const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api";

const API = {
  base: API_BASE_URL,

  student:
    import.meta.env.VITE_STUDENT_API_URL ||
    `${API_BASE_URL}/students`,

  teacher:
    import.meta.env.VITE_TEACHER_API_URL ||
    `${API_BASE_URL}/teacher`,

  teacherAuth:
    import.meta.env.VITE_TEACHER_AUTH_API_URL ||
    `${API_BASE_URL}/teachers`,

  teacherAssignments:
    import.meta.env.VITE_TEACHER_ASSIGNMENTS_API_URL ||
    `${API_BASE_URL}/teacher/assignments`,

  admin:
    import.meta.env.VITE_ADMIN_API_URL ||
    `${API_BASE_URL}/admin`,

  parentAuth:
    import.meta.env.VITE_PARENT_AUTH_API_URL ||
    `${API_BASE_URL}/parents`,

  parentAttendance:
    import.meta.env.VITE_PARENT_ATTENDANCE_API_URL ||
    `${API_BASE_URL}/parent/attendance`,

  institution:
    import.meta.env.VITE_INSTITUTION_API_URL ||
    `${API_BASE_URL}/institutions`,

  // Teacher and student attendance use the same backend records.
  teacherAttendance:
    import.meta.env.VITE_TEACHER_ATTENDANCE_API_URL ||
    `${API_BASE_URL}/attendance`,

  attendance:
    import.meta.env.VITE_STUDENT_ATTENDANCE_API_URL ||
    `${API_BASE_URL}/attendance`,

  adminAssignments:
    import.meta.env.VITE_ADMIN_TEACHER_ASSIGNMENTS_API_URL ||
    `${API_BASE_URL}/admin/teacher-assignments`,

  superAdmin:
    import.meta.env.VITE_SUPER_ADMIN_API_URL ||
    `${API_BASE_URL}/admin/super-admin`,

  assignment:
    import.meta.env.VITE_ASSIGNMENT_API_URL ||
    `${API_BASE_URL}/assignments`,

  meeting:
    import.meta.env.VITE_MEETING_API_URL ||
    `${API_BASE_URL}/meetings`,

  message:
    import.meta.env.VITE_MESSAGE_API_URL ||
    `${API_BASE_URL}/messages`,

  improvementPlan:
    import.meta.env.VITE_IMPROVEMENT_PLAN_API_URL ||
    `${API_BASE_URL}/improvement-plans`,

  ai:
    import.meta.env.VITE_AI_API_URL ||
    `${API_BASE_URL}/ai`,

  notification:
    import.meta.env.VITE_NOTIFICATION_API_URL ||
    `${API_BASE_URL}/notifications`,

  chatbot:
    import.meta.env.VITE_CHATBOT_API_URL ||
    `${API_BASE_URL}/chatbot`,

  supportQuery:
    import.meta.env.VITE_SUPPORT_QUERY_API_URL ||
    `${API_BASE_URL}/support-queries`,
};

export default API;