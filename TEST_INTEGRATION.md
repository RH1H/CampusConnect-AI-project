# CampusConnect AI - Integration Test Plan

## Overview
This document outlines the complete integration test plan for verifying all modules work together in the CampusConnect AI platform.

## Prerequisites
1. MongoDB running locally or accessible via connection string
2. Backend dependencies installed (`cd backend && npm install`)
3. Frontend dependencies installed (`npm install`)
4. Environment variables configured (see SETUP.md)

## Backend Startup
```bash
cd backend
npm run dev
# Server runs on http://localhost:5000
```

## Frontend Startup
```bash
npm run dev
# Frontend runs on http://localhost:5173
```

## Database Seeding
```bash
cd backend
npm run seed
# This will populate the database with demo data
```

## Demo Credentials

### Admin
- **Email**: admin@campusconnect.ai
- **Password**: Admin@123

### Teachers (10 teachers created)
- **Email format**: firstname.lastname1@campusconnect.ai
- **Password**: Teacher@123
- Example: aarav.sharma1@campusconnect.ai / Teacher@123

### Students (30 students created)
- **Email format**: firstname.lastname1@student.campusconnect.ai
- **Password**: Student@123
- Example: aarav.sharma1@student.campusconnect.ai / Student@123

### Parents (25 parents created)
- **Email format**: firstname.lastname1@parent.campusconnect.ai
- **Password**: Parent@123
- Example: aarav.sharma1@parent.campusconnect.ai / Parent@123

---

## Integration Test Checklist

### 1. Authentication & Authorization
- [ ] Admin login works
- [ ] Teacher login works (only Active teachers)
- [ ] Student login works
- [ ] Parent login works (only Active parents)
- [ ] Protected routes redirect to login when not authenticated
- [ ] Role-based access control works (teachers can't access admin routes, etc.)
- [ ] JWT tokens are properly stored and sent with requests

### 2. Admin Dashboard
- [ ] Dashboard loads with real statistics
- [ ] Students CRUD operations work
- [ ] Teachers CRUD operations work (including approval/rejection)
- [ ] Parents CRUD operations work (including verification)
- [ ] Institutions CRUD operations work
- [ ] Subjects CRUD operations work
- [ ] Teacher Assignments management works
- [ ] Notifications management works
- [ ] Settings page functional

### 3. Teacher Dashboard
- [ ] Dashboard loads with real statistics (classes, students, attendance, assignments)
- [ ] My Classes - view assigned classes with student counts
- [ ] Students - list all assigned students with search/filter
- [ ] Attendance - mark attendance for classes, view history, lock mechanism
- [ ] Assignments - create, edit, delete, view submissions, grade
- [ ] Timetable - view weekly schedule
- [ ] Announcements - create, edit, delete, publish
- [ ] Reports - view student performance, AI analytics
- [ ] Messages - send/receive messages with students and parents
- [ ] Profile - view and edit profile
- [ ] Settings - change password, notification preferences

### 4. Student Dashboard
- [ ] Dashboard loads with real statistics (attendance, assignments, results)
- [ ] Attendance - view attendance history and percentage
- [ ] Assignments - list with filters (all, pending, submitted, overdue, graded)
- [ ] Assignment Detail - view details, submit/resubmit, view feedback/grades
- [ ] Timetable - view weekly schedule
- [ ] Examinations/Results - view marks, grades, percentages
- [ ] Notifications - list with filters, mark as read
- [ ] Messages - view conversations with teachers
- [ ] Profile - view profile information
- [ ] Settings - change password, preferences

### 5. Parent Dashboard
- [ ] Dashboard loads with child overview
- [ ] Attendance - view child's attendance with stats
- [ ] Assignments - view child's assignments and status
- [ ] Reports - view academic performance
- [ ] Messages - communicate with teachers
- [ ] Notifications - receive absence alerts, assignment alerts, result notifications
- [ ] AI Progress Summary - view AI-generated insights
- [ ] Improvement Plan - collaborate with teacher

### 6. Admin Dashboard
- [ ] Dashboard statistics load correctly
- [ ] Institution management (CRUD, approval)
- [ ] Teacher management (approval, assignment)
- [ ] Parent management (verification)
- [ ] Student management
- [ ] Subject management
- [ ] Academic management (teacher assignments)
- [ ] Notifications management
- [ ] Settings configuration

### 7. AI Analytics
- [ ] Teacher AI Analytics - risk assessment dashboard
- [ ] Student AI Progress - progress summaries for students
- [ ] Parent AI Progress - child progress with recommendations
- [ ] Risk assessments generated and displayed
- [ ] AI recommendations generated for at-risk students
- [ ] Platform analytics for admin

### 8. Improvement Plans
- [ ] Create/view improvement plans
- [ ] Teacher/Parent/Student collaboration
- [ ] Goals with assignments and deadlines
- [ ] Progress tracking with percentage
- [ ] Comments and progress updates
- [ ] Responsibilities for each role

### 9. Attendance Workflow (Critical)
- [ ] Teacher marks attendance for class/section/subject/date
- [ ] Attendance locks after first submission
- [ ] Absent students trigger parent notifications
- [ ] Parent receives absence notification
- [ ] Parent can acknowledge notification
- [ ] Teacher sees acknowledgment status

### 10. Assignment Workflow
- [ ] Teacher creates assignment for class/section/subject
- [ ] Students in that class/section see assignment
- [ ] Students submit (text/file)
- [ ] Teacher views submissions
- [ ] Teacher grades and provides feedback
- [ ] Student sees grade and feedback
- [ ] Parent receives assignment notifications

### 11. Examination Workflow
- [ ] Admin creates examinations
- [ ] Teacher records marks
- [ ] Results published
- [ ] Students see results
- [ ] Parents see results

### 12. Messaging
- [ ] Teacher to Student messages
- [ ] Teacher to Parent messages
- [ ] Parent to Teacher messages
- [ ] Read/unread status
- [ ] Conversation history
- [ ] Real-time updates (if implemented)

### 13. Notifications
- [ ] Absence alerts to parents
- [ ] Assignment reminders to students
- [ ] Result notifications to students and parents
- [ ] Announcement notifications
- [ ] Read/unread status
- [ ] Mark as read / mark all as read

### 14. Improvement Plans
- [ ] Teacher creates plan for at-risk student
- [ ] Parent and student can view
- [ ] All parties can add comments
- [ ] Progress updates with percentages
- [ ] Goals with responsible parties and deadlines
- [ ] Completion percentage tracking

### 15. AI Features
- [ ] Risk assessment generation
- [ ] AI progress summaries (student, parent, teacher views)
- [ ] AI recommendations
- [ ] Platform analytics (admin)

---

## API Endpoint Verification

### Student Endpoints
- [ ] GET /api/students/profile - Get student profile
- [ ] GET /api/assignments/student - Get student assignments
- [ ] GET /api/assignments/student/results - Get student results
- [ ] GET /api/assignments/student/:assignmentId - Get assignment details
- [ ] GET /api/assignments/student/:assignmentId/submission - Get submission
- [ ] POST /api/assignments/:id/submit - Submit assignment
- [ ] GET /api/attendance/student - Get student attendance
- [ ] GET /api/messages/student - Get student messages
- [ ] GET /api/notifications/student - Get student notifications
- [ ] PUT /api/notifications/student/:id/read - Mark notification read

### Teacher Endpoints
- [ ] GET /api/teacher/assignments/my-assignments - Get teacher assignments
- [ ] POST /api/assignments - Create assignment
- [ ] GET /api/teacher/assignments/my-assignments - Get assigned classes
- [ ] GET /api/attendance/assignment/:id/students - Get students for attendance
- [ ] GET /api/attendance - Get attendance for date
- [ ] POST /api/attendance - Save attendance
- [ ] GET /api/teacher/students - Get assigned students
- [ ] GET /api/messages/teacher - Get teacher messages
- [ ] POST /api/messages/to-student - Send to student
- [ ] POST /api/messages/to-parent - Send to parent
- [ ] GET /api/ai/risk-assessment - Get risk assessments
- [ ] POST /api/ai/update-risk-assessments - Update risk assessments

### Parent Endpoints
- [ ] GET /api/parent/attendance - Get child's attendance
- [ ] GET /api/assignments/student - Get child's assignments
- [ ] GET /api/assignments/student/results - Get child's results
- [ ] GET /api/messages/parent - Get parent messages
- [ ] POST /api/messages/to-teacher - Send to teacher
- [ ] GET /api/notifications/parent - Get parent notifications
- [ ] GET /api/ai/student/:studentId - Get child's AI progress

### Admin Endpoints
- [ ] GET /api/admin/dashboard-stats - Dashboard statistics
- [ ] GET/POST/PUT/DELETE /api/admin/institutions
- [ ] GET /api/admin/teachers, /api/admin/teachers/pending
- [ ] PATCH /api/admin/teachers/:id/status
- [ ] GET /api/admin/parents, /api/admin/parents/pending
- [ ] PATCH /api/admin/parents/:id/status
- [ ] GET /api/admin/students
- [ ] GET/POST /api/admin/subjects
- [ ] GET/POST /api/admin/teacher-assignments

### AI Endpoints
- [ ] GET /api/ai/student/:studentId - Student analytics
- [ ] GET /api/ai/risk-assessment - Risk assessments
- [ ] POST /api/ai/update-risk-assessments - Update risk
- [ ] GET /api/ai/platform - Platform analytics

### Improvement Plan Endpoints
- [ ] GET /api/improvement-plans/student/:studentId - Get/create plan
- [ ] PUT /api/improvement-plans/:id - Update plan
- [ ] POST /api/improvement-plans/:id/comments - Add comment
- [ ] GET /api/improvement-plans/:studentId/recommendations - AI recommendations

---

## Verification Steps

### 1. Start Backend
```bash
cd backend
npm run dev
```
Verify: Server starts on port 5000, MongoDB connects successfully

### 2. Seed Database
```bash
cd backend
npm run seed
```
Verify: All demo data created successfully (check console output)

### 3. Start Frontend
```bash
npm run dev
```
Verify: Frontend compiles and serves on port 5173

### 4. Test Login Flows
1. Open http://localhost:5173
2. Click "Login" for each role
2. Test with demo credentials
3. Verify redirect to appropriate dashboard

### 4. Test Key Workflows

#### Workflow 1: Absent Student
1. Login as Teacher
2. Go to Attendance
3. Select class, section, subject, date
4. Mark student "Absent"
5. Save attendance
6. Login as Parent of that student
7. Verify notification appears
8. Acknowledge notification
9. Login as Teacher
10. Verify acknowledgment visible

#### Workflow 2: Assignment
1. Login as Teacher
2. Go to Assignments
3. Create assignment for class/section/subject
2. Login as Student in that class
3. Verify assignment appears
4. Submit assignment (text/file)
5. Login as Teacher
6. View submission
6. Grade and add feedback
7. Login as Student
7. Verify grade and feedback visible
8. Login as Parent
8. Verify notification received

#### Workflow 3: Examination
1. Login as Admin
2. Create examination (via assessments)
2. Login as Teacher
3. Record marks for students
3. Login as Student
4. View results
4. Login as Parent
5. View child's results

#### Workflow 5: Parent-Teacher Meeting
1. Login as Parent
2. Request meeting with teacher
2. Login as Teacher
3. View meeting request
3. Accept/Propose new time
4. Parent receives confirmation
5. Meeting takes place
5. Notes recorded
6. AI summary generated (if configured)

#### Workflow 4: Academic Risk
1. Run risk assessment update (Admin/Teacher)
2. View risk dashboard (Teacher)
3. Identify high-risk students
3. Create improvement plan
4. Teacher/Parent/Student add goals/actions
4. Track progress over time

---

## Common Issues & Fixes

### Issue: "Invalid token" errors
- Clear localStorage/sessionStorage
- Re-login

### Issue: CORS errors
- Verify backend CORS configuration allows frontend origin

### Issue: MongoDB connection failed
- Check MONGO_URI in .env
- Ensure MongoDB is running

### Issue: JWT_SECRET missing
- Generate with: `node backend/Seed/generateSecret.js`

### Issue: File upload fails
- Check uploads directory permissions
- Verify multer configuration

### Issue: Notifications not appearing
- Check notification service is called after attendance/assignment creation
- Verify notification routes are registered

---

## Success Criteria

All tests pass when:
1. All 5 roles can log in and access their dashboards
2. All CRUD operations work for each role
3. Workflows 1-5 complete end-to-end
4. Real-time updates work (notifications, messages)
4. Data persists correctly in MongoDB
5. Role-based access control enforced
6. No console errors in browser
7. No 500 errors in backend logs
8. All API endpoints return proper responses

---

## Performance Benchmarks

- Page load < 2 seconds
- API response < 500ms
- Database queries optimized with indexes
- Frontend bundle < 600KB gzipped
- No memory leaks in long-running sessions

---

## Deployment Checklist

- [ ] Environment variables set for production
- [ ] MongoDB Atlas or production MongoDB configured
- [ ] HTTPS enabled
- [ ] CORS configured for production domain
- [ ] Rate limiting enabled
- [ ] Logging configured
- [ ] Backup strategy for MongoDB
- [ ] Monitoring/alerting configured
- [ ] SSL certificates valid
- [ ] CDN for static assets

---

## Rollback Plan

If critical issues found:
1. Revert to previous Git commit
2. Restore MongoDB from backup
3. Restart services
4. Verify core functionality