const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const path = require("path");
const multer = require("multer");

dotenv.config();

const connectDB = require("./config/db");

const app = express();

// ===================================
// MIDDLEWARE
// ===================================
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ===================================
// STATIC FILES
// ===================================
app.use(
  "/uploads",
  express.static(path.join(__dirname, "uploads"))
);

// ===================================
// DATABASE CONNECTION
// ===================================
connectDB();

// ===================================
// TEST ROUTES
// ===================================
app.get("/", (req, res) => {
  res.json({
    message: "CampusConnect AI Backend Running Successfully",
  });
});

app.post("/api/test-body", (req, res) => {
  console.log("TEST BODY:", req.body);

  res.status(200).json({
    success: true,
    receivedData: req.body,
  });
});

// ===================================
// STUDENT ROUTES
// ===================================
app.use("/api/students", require("./routes/studentRoutes"));

// ===================================
// TEACHER ROUTES
// ===================================
app.use("/api/teachers", require("./routes/teacherRoutes"));

app.use("/api/teacher", require("./routes/teacherRoutes"));

app.use("/api/teacher", require("./routes/teacherASSRoutes"));

// ===================================
// TEACHER ASSIGNMENT ROUTES
// ===================================
app.use(
  "/api/teacher/assignments",
  require("./routes/teacherAssignmentRoutes")
);

// ===================================
// PARENT ROUTES
// ===================================
app.use("/api/parents", require("./routes/parentRoutes"));

// ===================================
// PARENT ATTENDANCE ROUTES
// ===================================
app.use(
  "/api/parent/attendance",
  require("./routes/parentAttendanceRoutes")
);

// ===================================
// ADMIN ROUTES
// ===================================
app.use("/api/admin", require("./routes/adminRoutes"));

app.use(
  "/api/admin/teacher-assignments",
  require("./routes/teacherAssignmentRoutes")
);

// ===================================
// INSTITUTION ROUTES
// ===================================
app.use(
  "/api/institutions",
  require("./routes/institutionRoutes")
);

// ===================================
// TEACHER ATTENDANCE ROUTES
// ===================================
app.use(
  "/api/attendance",
  require("./routes/attendanceRoutes")
);

// ===================================
// ASSIGNMENT AND SUBMISSION ROUTES
// ===================================
app.use(
  "/api/assignments",
  require("./routes/assignmentRoutes")
);

// ===================================
// STUDY MATERIAL ROUTES
// ===================================
app.use(
  "/api/study-materials",
  require("./routes/studyMaterialRoutes")
);

// ===================================
// MEETING ROUTES
// ===================================
app.use("/api/meetings", require("./routes/meetingRoutes"));

// ===================================
// MESSAGE ROUTES
// ===================================
app.use("/api/messages", require("./routes/messageRoutes"));

// ===================================
// IMPROVEMENT PLAN ROUTES
// ===================================
app.use(
  "/api/improvement-plans",
  require("./routes/improvementPlanRoutes")
);

// ===================================
// AI ANALYTICS ROUTES
// ===================================
app.use("/api/ai", require("./routes/aiRoutes"));

// ===================================
// NOTIFICATION ROUTES
// ===================================
app.use("/api/notifications", require("./routes/notificationRoutes"));

// ===================================
// CHATBOT ROUTES
// ===================================
app.use("/api/chatbot", require("./routes/chatbotRoutes"));

// ===================================
// SUPPORT QUERY ROUTES
// ===================================
app.use("/api/support-queries", require("./routes/supportQueryRoutes"));

// ===================================
// ERROR HANDLING
// ===================================
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({
      success: false,
      message:
        err.code === "LIMIT_FILE_SIZE"
          ? "Profile picture must be below 2 MB"
          : err.message,
    });
  }

  if (err) {
    console.error("Server error:", err);

    return res.status(400).json({
      success: false,
      message: err.message,
    });
  }

  next();
});

// ===================================
// START SERVER
// ===================================
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});