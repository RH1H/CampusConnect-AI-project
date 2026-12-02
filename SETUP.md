# CampusConnect AI - Setup & Deployment Guide

## Prerequisites

### Backend Requirements
- **Node.js** v18+ 
- **MongoDB** (local or Atlas)
- **npm** or **yarn**

### Frontend Requirements
- **Node.js** v18+
- **npm** or **yarn**

---

## Backend Setup

### 1. Navigate to backend directory
```bash
cd backend
```

### 2. Install dependencies
```bash
npm install
```

### 3. Environment Configuration
Create/update `.env` file in backend root:
```env
PORT=5000
MONGO_URI=mongodb://localhost:27017/campusconnect
# OR for MongoDB Atlas:
# MONGO_URI=mongodb+srv://username:password@cluster.mongodb.net/campusconnect
JWT_SECRET=your-super-secure-jwt-secret-key-here-min-32-chars
NODE_ENV=development
```

**Generate JWT Secret:**
```bash
node Seed/generateSecret.js
```

### 4. Start MongoDB
Make sure MongoDB is running locally or use MongoDB Atlas connection string.

### 5. Start Backend Server
```bash
# Development
npm run dev

# Production
npm start
```

Server runs on `http://localhost:5000`

---

## Frontend Setup

### 1. Navigate to frontend root (campusconnect-ai)
```bash
cd campusconnect-ai
```

### 2. Install dependencies
```bash
npm install
```

### 3. Environment Configuration
Create `.env` file in frontend root:
```env
VITE_API_BASE_URL=http://localhost:5000/api
VITE_STUDENT_API_URL=http://localhost:5000/api/students
VITE_TEACHER_API_URL=http://localhost:5000/api/teacher
VITE_TEACHER_AUTH_API_URL=http://localhost:5000/api/teachers
VITE_TEACHER_ASSIGNMENTS_API_URL=http://localhost:5000/api/teacher/assignments
VITE_ADMIN_API_URL=http://localhost:5000/api/admin
VITE_PARENT_AUTH_API_URL=http://localhost:5000/api/parents
VITE_PARENT_ATTENDANCE_API_URL=http://localhost:5000/api/parent/attendance
VITE_INSTITUTION_API_URL=http://localhost:5000/api/institutions
VITE_TEACHER_ATTENDANCE_API_URL=http://localhost:5000/api/attendance
VITE_ADMIN_TEACHER_ASSIGNMENTS_API_URL=http://localhost:5000/api/admin/teacher-assignments
VITE_SUPER_ADMIN_API_URL=http://localhost:5000/api/admin/super-admin
VITE_ASSIGNMENT_API_URL=http://localhost:5000/api/assignments
VITE_MEETING_API_URL=http://localhost:5000/api/meetings
VITE_MESSAGE_API_URL=http://localhost:5000/api/messages
VITE_IMPROVEMENT_PLAN_API_URL=http://localhost:5000/api/improvement-plans
VITE_AI_API_URL=http://localhost:5000/api/ai
VITE_NOTIFICATION_API_URL=http://localhost:5000/api/notifications
```

### 4. Start Frontend Development Server
```bash
npm run dev
```

Frontend runs on `http://localhost:5173`

---

## Database Models Overview

The system uses MongoDB with the following collections:

### Core Models
- **User/Authentication**
  - `Admin` - Platform administrators (role: admin, superadmin)
  - `Teacher` - Teachers with subjects, departments
  - `Student` - Students with courses, sections, parent linking codes
  - `Parent` - Parents linked to students

- **Academic**
  - `Institution` - Schools/colleges
  - `Subject` - Course subjects with codes, credits
  - `TeacherAssignment` - Teacher-class-subject mappings
  - `Attendance` - Daily attendance records
  - `Assignment` - Homework/assignments
  - `Submission` - Student submissions
  - `Assessment` - Exams/tests
  - `Result` - Exam results

- **Communication**
  - `Message` - Inter-role messaging
  - `Meeting` - Parent-teacher meetings
  - `Notification` - In-app notifications

- **AI & Analytics**
  - `StudentRiskAssessment` - AI-powered risk detection
  - `ImprovementPlan` - Collaborative improvement plans
  - `Intervention` - Teacher interventions

---

## Demo Login Credentials

### Super Admin
- **Email:** superadmin@campusconnect.ai
- **Password:** SuperAdmin@123
- **URL:** `/superadmin/login`

### Institution Admin
- **Email:** admin@campusconnect.ai
- **Password:** Admin@123
- **URL:** `/admin/login`

### Teacher
- **Email:** teacher@campusconnect.ai (or Teacher ID)
- **Password:** Teacher@123
- **URL:** `/teacher/login`

### Parent
- **Email:** parent@campusconnect.ai
- **Password:** Parent@123
- **URL:** `/parent/login`

### Student
- **Student ID:** STU001
- **Password:** Student@123
- **URL:** `/student/login`

> **Note:** These accounts need to be created in the database first. Use the registration pages or seed scripts.

---

## Feature Verification Checklist

### Phase 1: Authentication & Roles
- [ ] Student registration & login
- [ ] Teacher registration & login (pending admin approval)
- [ ] Parent registration & login (pending verification)
- [ ] Admin login
- [ ] Super Admin login
- [ ] Role-based route protection
- [ ] JWT token management
- [ ] Logout functionality

### Phase 2: Admin Features
- [ ] Dashboard statistics
- [ ] Institution CRUD
- [ ] Teacher approval/rejection
- [ ] Parent verification/approval
- [ ] Student management
- [ ] Subject management
- [ ] Teacher assignments

### Phase 3: Teacher Features
- [ ] Dashboard with stats
- [ ] My Classes
- [ ] Students list
- [ ] Attendance marking
- [ ] Assignment creation
- [ ] Assignment grading
- [ ] Timetable
- [ ] Announcements
- [ ] Reports
- [ ] Messages
- [ ] AI Analytics
- [ ] Improvement Plans

### Phase 4: Parent Features
- [ ] Dashboard
- [ ] Child's attendance
- [ ] Child's assignments
- [ ] Child's results
- [ ] AI Progress Summary
- [ ] Messages to teachers
- [ ] Meeting requests
- [ ] Improvement Plan collaboration

### Phase 5: Student Features
- [ ] Dashboard
- [ ] Attendance view
- [ ] Assignments list
- [ ] Assignment submission
- [ ] Timetable
- [ ] Results
- [ ] AI Progress Summary
- [ ] Messages
- [ ] Improvement Plan view

### Phase 6: AI & Analytics
- [ ] Student Risk Assessment
- [ ] AI Progress Summaries (Parent/Teacher views)
- [ ] Risk Detection Dashboard
- [ ] AI Recommendations
- [ ] Platform Analytics (Super Admin)

### Phase 7: Improvement Plans
- [ ] Create/Edit improvement plans
- [ ] Goals with assignments (teacher/parent/student)
- [ ] Progress timeline
- [ ] Collaborative comments
- [ ] Responsibility tracking
- [ ] Completion percentage

### Phase 8: Communication
- [ ] Real-time messaging
- [ ] Notifications system
- [ ] Meeting scheduling
- [ ] Multi-language support (English/Hindi/Telugu)

---

## API Endpoints Summary

### Authentication
- `POST /api/students/register` - Student registration
- `POST /api/students/login` - Student login
- `POST /api/teachers/register` - Teacher registration
- `POST /api/teachers/login` - Teacher login
- `POST /api/parents/register` - Parent registration
- `POST /api/parents/login` - Parent login
- `POST /api/admin/login` - Admin login
- `POST /api/admin/super-admin/login` - Super Admin login

### Student
- `GET /api/students/profile` - Get profile
- `GET /api/students/subjects` - Get subjects
- `PUT /api/students/subjects` - Save subjects
- `GET /api/assignments/student` - Get assignments
- `POST /api/assignments/:id/submit` - Submit assignment
- `GET /api/assignments/student/results` - Get results
- `GET /api/ai/student/:id` - AI progress summary

### Teacher
- `GET /api/teacher/assignments/my-assignments` - Get assignments
- `GET /api/teacher/students` - Get students
- `GET /api/attendance/assignment/:id/students` - Get attendance students
- `GET /api/attendance?assignmentId=&date=` - Get attendance
- `POST /api/attendance` - Save attendance
- `POST /api/assignments` - Create assignment
- `PUT /api/assignments/:id/submissions/:subId/grade` - Grade submission
- `POST /api/meetings/request/:studentId` - Request meeting
- `GET /api/meetings/teacher/:id` - Get meetings
- `GET /api/messages/teacher` - Get messages
- `POST /api/messages/to-parent` - Send to parent
- `GET /api/ai/risk-assessment` - Risk assessments
- `POST /api/ai/update-risk-assessments` - Update risk
- `GET /api/improvement-plan/student/:id` - Get improvement plan
- `PUT /api/improvement-plan/:id` - Update plan

### Parent
- `GET /api/parent/attendance` - Child's attendance
- `GET /api/assignments/student` - Child's assignments
- `GET /api/assignments/student/results` - Child's results
- `GET /api/ai/student/:id` - AI progress summary
- `POST /api/messages/to-teacher` - Send to teacher
- `POST /api/meetings/request/:studentId` - Request meeting
- `GET /api/improvement-plan/student/:id` - Get improvement plan
- `PUT /api/improvement-plan/:id` - Update plan

### Admin
- `GET /api/admin/dashboard-stats` - Statistics
- `GET/POST/PUT/DELETE /api/admin/institutions` - Institutions
- `GET /api/admin/teachers` - All teachers
- `GET /api/admin/teachers/pending` - Pending teachers
- `PATCH /api/admin/teachers/:id/status` - Approve/reject teacher
- `GET /api/admin/parents` - All parents
- `GET /api/admin/parents/pending` - Pending parents
- `PATCH /api/admin/parents/:id/status` - Approve/reject parent
- `GET /api/admin/students` - All students
- `GET/POST /api/admin/subjects` - Subjects
- `GET/POST /api/admin/teacher-assignments` - Teacher assignments

### Super Admin
- `GET /api/admin/super-admin/stats` - Platform stats
- `GET /api/admin/super-admin/institutions/pending` - Pending institutions
- `PATCH /api/admin/super-admin/institutions/:id/approve` - Approve institution
- `GET /api/admin/super-admin/users` - All users
- `POST /api/admin/super-admin` - Create super admin

---

## Production Deployment

### Backend
1. Set `NODE_ENV=production`
2. Use strong JWT_SECRET (64+ chars)
3. Use MongoDB Atlas or managed MongoDB
4. Set up reverse proxy (nginx)
5. Enable HTTPS
6. Configure CORS for production domain
7. Set up PM2 or similar process manager

### Frontend
1. Build: `npm run build`
2. Deploy `dist/` folder to CDN/static hosting
3. Configure API URL for production
4. Set up SPA routing redirects

---

## Troubleshooting

### Common Issues

**MongoDB Connection Failed**
- Check MONGO_URI in .env
- Ensure MongoDB is running
- Check network/firewall for Atlas

**JWT Token Invalid**
- Check JWT_SECRET matches in .env
- Clear localStorage/sessionStorage
- Token expired - login again

**CORS Errors**
- Backend CORS allows all origins in development
- For production, configure specific origins

**API 404 Errors**
- Check API_BASE_URL in frontend .env
- Verify backend routes match frontend calls
- Check server is running on correct port

**Attendance Locked**
- Attendance can only be submitted once per day per class
- Only admin can unlock/modify

---

## Development Tips

### Running Both Servers
```bash
# Terminal 1 - Backend
cd backend && npm run dev

# Terminal 2 - Frontend
cd campusconnect-ai && npm run dev
```

### Database Seeding
Create initial admin user:
```javascript
// In MongoDB shell or script
db.admins.insertOne({
  name: "Super Admin",
  email: "superadmin@campusconnect.ai",
  password: "$2a$12$hashedpassword",
  role: "superadmin",
  status: "Active",
  createdAt: new Date()
});
```

### Viewing Logs
- Backend: Console output
- Frontend: Browser DevTools Console
- Network: Browser DevTools Network tab

---

## Support

For issues or questions:
- Check browser console for errors
- Check backend console for errors
- Verify API endpoints in Network tab
- Ensure all environment variables are set

---

## License

MIT License - CampusConnect AI