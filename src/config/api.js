const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:5000/api";

const API = {
  base: API_BASE_URL,

  // Student APIs
  student:
    import.meta.env.VITE_STUDENT_API_URL ||
    `${API_BASE_URL}/students`,

  // Teacher APIs
  teacher:
    import.meta.env.VITE_TEACHER_API_URL ||
    `${API_BASE_URL}/teacher`,

  teacherAuth:
    import.meta.env.VITE_TEACHER_AUTH_API_URL ||
    `${API_BASE_URL}/teachers`,

  teacherAssignments:
    import.meta.env.VITE_TEACHER_ASSIGNMENTS_API_URL ||
    `${API_BASE_URL}/teacher/assignments`,

  // Admin APIs
  admin:
    import.meta.env.VITE_ADMIN_API_URL ||
    `${API_BASE_URL}/admin`,

  adminAssignments:
    import.meta.env.VITE_ADMIN_TEACHER_ASSIGNMENTS_API_URL ||
    `${API_BASE_URL}/admin/teacher-assignments`,

// Phase 6: Predictive Academic Intelligence APIs
  predictive:
    import.meta.env.VITE_PREDICTIVE_API_URL ||
    `${API_BASE_URL}/predictive`,
  // Parent APIs
  parentAuth:
    import.meta.env.VITE_PARENT_AUTH_API_URL ||
    `${API_BASE_URL}/parent`,

  parentAttendance:
    import.meta.env.VITE_PARENT_ATTENDANCE_API_URL ||
    `${API_BASE_URL}/parent/attendance`,

  // Institution APIs
  institution:
    import.meta.env.VITE_INSTITUTION_API_URL ||
    `${API_BASE_URL}/institutions`,

  // Attendance APIs
  teacherAttendance:
    import.meta.env.VITE_TEACHER_ATTENDANCE_API_URL ||
    `${API_BASE_URL}/attendance`,

  attendance:
    import.meta.env.VITE_STUDENT_ATTENDANCE_API_URL ||
    `${API_BASE_URL}/attendance`,

  // Assignment APIs
  assignment:
    import.meta.env.VITE_ASSIGNMENT_API_URL ||
    `${API_BASE_URL}/assignments`,

  // Study Materials APIs - Phase 1
  studyMaterial:
    import.meta.env.VITE_STUDY_MATERIAL_API_URL ||
    `${API_BASE_URL}/study-materials`,

  // Academic Calendar APIs - Phase 2
  academicCalendar:
    import.meta.env.VITE_ACADEMIC_CALENDAR_API_URL ||
    `${API_BASE_URL}/academic-calendar`,

  // Exam Schedule APIs - Phase 2
  examSchedule:
    import.meta.env.VITE_EXAM_SCHEDULE_API_URL ||
    `${API_BASE_URL}/exam-schedules`,

  // Leave Management APIs - Phase 3
  leaves:
    import.meta.env.VITE_LEAVES_API_URL ||
    `${API_BASE_URL}/leaves`,

  // Meeting APIs
  meeting:
    import.meta.env.VITE_MEETING_API_URL ||
    `${API_BASE_URL}/meetings`,

  // Messaging APIs
  message:
    import.meta.env.VITE_MESSAGE_API_URL ||
    `${API_BASE_URL}/messages`,

  // Improvement Plan APIs
  improvementPlan:
    import.meta.env.VITE_IMPROVEMENT_PLAN_API_URL ||
    `${API_BASE_URL}/improvement-plans`,

  // Artificial Intelligence APIs
  ai:
    import.meta.env.VITE_AI_API_URL ||
    `${API_BASE_URL}/ai`,

  // Phase 4: Performance Analytics & Early Warning APIs
  analytics:
    import.meta.env.VITE_ANALYTICS_API_URL ||
    `${API_BASE_URL}/analytics`,

  interventions:
    import.meta.env.VITE_INTERVENTIONS_API_URL ||
    `${API_BASE_URL}/interventions`,

  // Phase 5: RAG AI Learning Assistant APIs
  learning:
    import.meta.env.VITE_LEARNING_API_URL ||
    `${API_BASE_URL}/learning`,

  // Notification APIs
  notification:
    import.meta.env.VITE_NOTIFICATION_API_URL ||
    `${API_BASE_URL}/notifications`,

  // Chatbot APIs
  chatbot:
    import.meta.env.VITE_CHATBOT_API_URL ||
    `${API_BASE_URL}/chatbot`,

  // Support Query APIs
  supportQuery:
    import.meta.env.VITE_SUPPORT_QUERY_API_URL ||
    `${API_BASE_URL}/support-queries`,
};

export default API;