# CampusConnect AI

### Intelligent Parent, Teacher & Student Collaboration Platform

![React](https://img.shields.io/badge/React-Frontend-61DAFB?logo=react)
![Node.js](https://img.shields.io/badge/Node.js-Backend-339933?logo=nodedotjs)
![Express](https://img.shields.io/badge/Express.js-API-000000?logo=express)
![MongoDB](https://img.shields.io/badge/MongoDB-Database-47A248?logo=mongodb)
![Status](https://img.shields.io/badge/Status-Active%20Development-blue)

## Overview

CampusConnect AI is a full-stack academic management and collaboration platform connecting students, teachers, parents and administrators through a centralized digital workspace. It simplifies academic operations, improves parent communication and supports intelligent academic monitoring.

## Objectives

- Digitize academic and administrative activities.
- Improve communication between parents, teachers and students.
- Track attendance, assignments and academic progress.
- Automate absence notifications to parents.
- Provide centralized academic support and leave management.
- Build a foundation for AI-assisted academic insights and early interventions.

## Key Features

### Admin Portal
- Dashboard and institutional statistics
- Student, teacher and parent management
- Institution and subject management
- Teacher approval and subject allocation
- Attendance monitoring
- Academic calendar and examination scheduling
- Leave management and approval workflows
- Support query management and notifications

### Teacher Portal
- Assigned classes and student lists
- Subject-wise attendance management
- Assignment and study material management
- Timetable, announcements and academic reports
- Academic calendar and examination schedules
- Leave management and communication tools

### Student Portal
- Personalized academic dashboard
- Subject selection and attendance tracking
- Assignments and study materials
- Examination schedules and academic notifications
- Leave requests and support queries
- Chatbot assistance

### Parent Portal
- Linked student academic information
- Child attendance monitoring
- Academic progress and assignment updates
- Notifications and teacher communication
- Support queries and chatbot assistance

## Recent Enhancements

| Feature | Description |
| --- | --- |
| Automated email notifications | Notify the linked parent when a student is marked absent. |
| Leave management | Centralized leave request and administrative review workflow. |
| Support chatbot | Help users navigate common questions and raise support queries. |
| Support query management | Enable administrators to review and manage user queries. |
| Academic calendar | Publish institutional events and academic milestones. |
| Examination scheduling | Manage examination dates, subjects, class cohorts and halls. |
| Dashboard layout | Fixed sidebar and top navigation with independently scrolling content. |

## Technology Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React.js, Vite, JavaScript, CSS |
| UI | Lucide React, responsive dashboard components |
| Backend | Node.js, Express.js |
| Database | MongoDB Atlas, Mongoose |
| Authentication | JSON Web Tokens (JWT), role-based access control |
| Email | Nodemailer, SMTP |
| File uploads | Multer |
| API communication | REST APIs, Axios |
| Version control | Git, GitHub |

## System Architecture

```mermaid
flowchart TD
    A[Admin Portal] --> E[React + Vite Frontend]
    B[Teacher Portal] --> E
    C[Student Portal] --> E
    D[Parent Portal] --> E
    E --> F[Express REST API]
    F --> G[Authentication and Role Authorization]
    G --> H[Controllers and Business Logic]
    H --> I[(MongoDB Atlas)]
    H --> J[Email Notification Service]
    J --> K[Parent Email]
    H --> L[Support and Leave Workflows]
```

## Repository Structure

```text
CampusConnect-AI-project/
├── backend/             # Express backend
│   ├── config/          # Database configuration
│   ├── controllers/     # Business logic
│   ├── middleware/      # Authentication and authorization
│   ├── models/          # MongoDB schemas
│   ├── routes/          # REST API routes
│   ├── server.js
│   └── package.json
├── public/              # Public assets
├── src/                 # React frontend
│   ├── components/      # Reusable UI components
│   ├── config/          # API configuration
│   ├── pages/           # Role-specific portals
│   └── services/        # API services
├── .gitignore
├── package.json
├── vite.config.js
├── SETUP.md
├── TEST_INTEGRATION.md
└── README.md
```

## Getting Started

### Prerequisites

- Node.js and npm (compatible with the project's dependencies)
- MongoDB Atlas account or a local MongoDB instance
- Git
- SMTP credentials for email notifications

### 1. Clone the repository

```bash
git clone https://github.com/RH1H/CampusConnect-AI-project.git
cd CampusConnect-AI-project
```

### 2. Install frontend dependencies

```bash
npm install
```

### 3. Install backend dependencies

```bash
cd backend
npm install
```

### 4. Configure environment variables

Create a `.env` file inside `backend/`. Example configuration (confirm variable names against the backend configuration):

```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_secure_random_secret
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@example.com
SMTP_PASS=your_smtp_app_password
```

Create a `.env` file in the repository root for the frontend:

```env
VITE_API_BASE_URL=http://localhost:5000/api
```

Never commit real credentials, API keys, database connection strings or `.env` files to GitHub.

### 5. Start the backend

From the `backend` directory:

```bash
node server.js
```

Backend: http://localhost:5000

### 6. Start the frontend

Open a separate terminal in the repository root:

```bash
npm run dev
```

Frontend: http://localhost:5173

## API Overview

| API prefix | Purpose |
| --- | --- |
| `/api/admin` | Administrative operations |
| `/api/students` | Student authentication and academic operations |
| `/api/teachers` | Teacher authentication |
| `/api/teacher` | Teacher academic operations |
| `/api/attendance` | Attendance management |
| `/api/parent` | Parent authentication and linked student information |
| `/api/study-materials` | Study material management |

## Attendance Notification Workflow

1. A teacher selects an assigned class and attendance date.
2. The teacher marks each eligible student as present or absent.
3. Attendance records are saved in MongoDB.
4. The notification service identifies absent students and their linked parents.
5. An email notification is sent to the relevant parent using SMTP.

## Security Considerations

- JWT-based authentication and role-based authorization.
- Institution and class-level access restrictions.
- Server-side validation of academic records.
- Protected credentials through environment variables.
- Student and parent information must be handled with appropriate privacy controls.

## Future Enhancements

- SMS and push notifications
- AI-powered academic performance prediction
- Personalized learning recommendations
- Intelligent attendance risk alerts
- Multilingual chatbot support
- AI-generated academic summaries for parents
- Mobile application and cloud deployment
- Expanded automated testing and security hardening

## Testing and Documentation

Refer to [SETUP.md](SETUP.md) for additional setup instructions and [TEST_INTEGRATION.md](TEST_INTEGRATION.md) for integration testing guidance.

## Developer

**Yadavareddy Rohith**

B.Tech – Artificial Intelligence & Data Science

GitHub: [RH1H](https://github.com/RH1H)

## Project Status

Active development. Core academic management features are being integrated and improved. AI enhancements and additional notification channels are part of the ongoing roadmap.

## License

No license is specified here. Refer to the repository owner for usage and distribution permissions.

---

**CampusConnect AI — Connecting Education, Communication and Intelligence.**
