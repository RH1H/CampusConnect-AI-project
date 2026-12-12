
const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const path = require("path");
const multer = require("multer");
const mongoose = require("mongoose");

dotenv.config({ quiet: true });

// ===================================
// TIME ZONE CONFIGURATION
// ===================================

process.env.TZ = process.env.TZ || "Asia/Kolkata";

// ===================================
// IMPORT SERVICES
// ===================================

const connectDB = require("./config/db");

const notificationService = require(
  "./services/notificationService"
);
const documentProcessingService = require(
  "./services/documentProcessingService"
);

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
// TEST ROUTES
// ===================================

app.get("/", (req, res) => {
  res.json({
    message: "CampusConnect AI Backend Running Successfully",
  });
});

app.post("/api/test-body", (req, res) => {
  res.status(200).json({
    success: true,
    receivedData: req.body,
  });
});

// ===================================
// STUDENT ROUTES
// ===================================

app.use(
  "/api/students",
  require("./routes/studentRoutes")
);

// ===================================
// TEACHER ROUTES
// ===================================

app.use(
  "/api/teachers",
  require("./routes/teacherRoutes")
);

app.use(
  "/api/teacher",
  require("./routes/teacherRoutes")
);

app.use(
  "/api/teacher",
  require("./routes/teacherASSRoutes")
);

// ===================================
// TEACHER ASSIGNMENT ROUTES
// ===================================

app.use(
  "/api/teacher/assignments",
  require("./routes/teacherAssignmentRoutes")
);

// ===================================
// PARENT ATTENDANCE ROUTES
// ===================================

app.use(
  "/api/parent/attendance",
  require("./routes/parentAttendanceRoutes")
);

// ===================================
// PARENT ROUTES
// ===================================

app.use(
  "/api/parent",
  require("./routes/parentRoutes")
);

// ===================================
// ADMIN ROUTES
// ===================================

app.use(
  "/api/admin",
  require("./routes/adminRoutes")
);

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
// ATTENDANCE ROUTES
// ===================================

app.use(
  "/api/attendance",
  require("./routes/attendanceRoutes")
);

// ===================================
// ASSIGNMENT ROUTES
// ===================================

app.use(
  "/api/assignments",
  require("./routes/assignmentRoutes")
);

// ===================================
// STUDY MATERIAL ROUTES - PHASE 1
// ===================================

app.use(
  "/api/study-materials",
  require("./routes/studyMaterialRoutes")
);

// ===================================
// ACADEMIC CALENDAR ROUTES - PHASE 2
// ===================================

app.use(
  "/api/academic-calendar",
  require("./routes/academicCalendarRoutes")
);

// ===================================
// EXAM SCHEDULE ROUTES - PHASE 2
// ===================================

app.use(
  "/api/exam-schedules",
  require("./routes/examScheduleRoutes")
);

// ===================================
// LEAVE MANAGEMENT ROUTES - PHASE 3
// ===================================

app.use(
  "/api/leaves",
  require("./routes/leaveRoutes")
);

// ===================================
// MEETING ROUTES
// ===================================

app.use(
  "/api/meetings",
  require("./routes/meetingRoutes")
);

// ===================================
// MESSAGE ROUTES
// ===================================

app.use(
  "/api/messages",
  require("./routes/messageRoutes")
);

// ===================================
// IMPROVEMENT PLAN ROUTES
// ===================================

app.use(
  "/api/improvement-plans",
  require("./routes/improvementPlanRoutes")
);

// ===================================
// AI ANALYTICS & PHASE 4 ROUTES
// ===================================

app.use(
  "/api/ai",
  require("./routes/aiRoutes")
);

app.use(
  "/api/analytics",
  require("./routes/analyticsRoutes")
);

app.use("/api/predictive", require("./routes/predictiveRoutes"));

app.use(
  "/api/interventions",
  require("./routes/interventionRoutes")
);

// ===================================
// AI LEARNING ASSISTANT (RAG) - PHASE 5
// ===================================

app.use(
  "/api/learning/documents",
  require("./routes/learningDocumentRoutes")
);

app.use(
  "/api/learning",
  require("./routes/aiLearningRoutes")
);

// ===================================
// NOTIFICATION ROUTES
// ===================================

app.use(
  "/api/notifications",
  require("./routes/notificationRoutes")
);

// ===================================
// CHATBOT ROUTES
// ===================================

app.use(
  "/api/chatbot",
  require("./routes/chatbotRoutes")
);

// ===================================
// SUPPORT QUERY ROUTES
// ===================================

app.use(
  "/api/support-queries",
  require("./routes/supportQueryRoutes")
);

// ===================================
// API ROUTE NOT FOUND
// ===================================

app.use("/api", (req, res) => {
  return res.status(404).json({
    success: false,
    message: "API endpoint not found.",
    path: req.originalUrl,
    method: req.method,
  });
});

// ===================================
// GLOBAL ERROR HANDLING
// ===================================

app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  // Multer upload errors
  if (err instanceof multer.MulterError) {
    return res.status(400).json({
      success: false,
      message:
        err.code === "LIMIT_FILE_SIZE"
          ? "Uploaded file exceeds the allowed size limit."
          : err.message,
    });
  }

  // Mongoose validation errors
  if (err.name === "ValidationError") {
    return res.status(400).json({
      success: false,
      message: err.message,
    });
  }

  // Invalid MongoDB ObjectId
  if (err.name === "CastError") {
    return res.status(400).json({
      success: false,
      message: "Invalid record ID or field value.",
    });
  }

  // Duplicate MongoDB records
  if (err.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "A record with these details already exists.",
    });
  }

  // General server errors
  console.error("Server error:", err.message);

  const requestedStatus = Number(
    err.statusCode || err.status || 500
  );

  const statusCode =
    Number.isInteger(requestedStatus) &&
    requestedStatus >= 400 &&
    requestedStatus <= 599
      ? requestedStatus
      : 500;

  return res.status(statusCode).json({
    success: false,
    message:
      statusCode >= 500
        ? "Internal server error."
        : err.message,
  });
});

// ===================================
// SERVER CONFIGURATION
// ===================================

const PORT = process.env.PORT || 5000;

const EXAM_REMINDER_INTERVAL_MS =
  30 * 60 * 1000;

const EXAM_REMINDERS_ENABLED =
  process.env.EXAM_REMINDERS_ENABLED !== "false";

let server = null;
let isShuttingDown = false;

// ===================================
// START SERVER
// ===================================

const startServer = async () => {
  try {
    // Connect to MongoDB
    await connectDB();

    if (mongoose.connection.readyState !== 1) {
      throw new Error(
        "MongoDB connection was not established."
      );
    }

    // Initialize notification and Phase 5 learning indexes
    const Notification = require("./models/Notification");
    const LearningDocument = require("./models/LearningDocument");
    const DocumentChunk = require("./models/DocumentChunk");

    await Promise.all([
      Notification.init(),
      LearningDocument.init(),
      DocumentChunk.init(),
    ]);

    // Verify examination reminder service
    if (
      EXAM_REMINDERS_ENABLED &&
      typeof notificationService
        .startExamReminderScheduler !== "function"
    ) {
      throw new Error(
        "Exam reminder scheduler is missing."
      );
    }

    // Start Express server
    server = app.listen(PORT);

    // Handle server errors
    server.on("error", (error) => {
      console.error(
        "HTTP server error:",
        error.message
      );

      shutdownServer("SERVER_ERROR", 1);
    });

    // Start background services
    server.once("listening", () => {
      try {
        if (EXAM_REMINDERS_ENABLED) {
          notificationService.startExamReminderScheduler(
            EXAM_REMINDER_INTERVAL_MS
          );
        }

        // Resume any pending/interrupted RAG document jobs non-blockingly
        documentProcessingService
          .recoverPendingDocuments()
          .then((count) => {
            if (count > 0) {
              console.log(`Recovered ${count} pending learning document job(s).`);
            }
          })
          .catch((err) => {
            console.error("Learning document recovery warning:", err.message);
          });

        // Display only server connection status
        console.log(`Server running on port ${PORT}`);

      } catch (error) {
        console.error(
          "Server initialization failed:",
          error.message
        );

        shutdownServer("INITIALIZATION_ERROR", 1);
      }
    });

  } catch (error) {
    console.error(
      "Failed to start CampusConnect AI:",
      error.message
    );

    if (
      typeof notificationService
        .stopExamReminderScheduler === "function"
    ) {
      notificationService.stopExamReminderScheduler();
    }

    await mongoose.disconnect().catch(() => {});

    process.exit(1);
  }
};

// ===================================
// GRACEFUL SERVER SHUTDOWN
// ===================================

const shutdownServer = async (
  signal,
  exitCode = 0
) => {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;

  const shutdownTimeout = setTimeout(() => {
    console.error(
      "Graceful shutdown timed out."
    );

    process.exit(1);
  }, 10000);

  shutdownTimeout.unref();

  try {
    // Stop automatic examination reminders
    if (
      typeof notificationService
        .stopExamReminderScheduler === "function"
    ) {
      notificationService.stopExamReminderScheduler();
    }

    // Close HTTP server
    if (server && server.listening) {
      await new Promise((resolve, reject) => {
        server.close((error) => {
          if (error) {
            return reject(error);
          }

          resolve();
        });
      });
    }

    // Disconnect MongoDB
    await mongoose.disconnect();

    clearTimeout(shutdownTimeout);

    process.exit(exitCode);

  } catch (error) {
    console.error(
      "Shutdown error:",
      error.message
    );

    clearTimeout(shutdownTimeout);

    process.exit(1);
  }
};

// ===================================
// PROCESS SIGNALS
// ===================================

process.on("SIGINT", () => {
  shutdownServer("SIGINT");
});

process.on("SIGTERM", () => {
  shutdownServer("SIGTERM");
});

// ===================================
// INITIALIZE APPLICATION
// ===================================

startServer();