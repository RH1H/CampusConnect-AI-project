const mongoose = require("mongoose");

const QUIZ_DIFFICULTIES = ["easy", "medium", "hard"];
const QUESTION_TYPES = ["mcq", "true_false", "short_answer", "mixed"];
const SUPPORTED_LANGUAGES = ["English", "Telugu", "Hindi"];

const sourceRefSchema = new mongoose.Schema(
  {
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "LearningDocument",
      default: null,
    },
    title: { type: String, trim: true, default: "" },
    pageNumber: { type: Number, min: 1, default: 1 },
    pageRange: {
      start: { type: Number, min: 1, default: 1 },
      end: { type: Number, min: 1, default: 1 },
    },
    snippet: { type: String, trim: true, maxlength: 350, default: "" },
  },
  { _id: false }
);

const quizQuestionSchema = new mongoose.Schema(
  {
    questionIndex: { type: Number, required: true, min: 0 },
    type: {
      type: String,
      enum: ["mcq", "true_false", "short_answer"],
      required: true,
    },
    questionText: { type: String, required: true, trim: true, maxlength: 1000 },
    options: { type: [String], default: [] },
    correctAnswer: { type: String, required: true, trim: true, maxlength: 1000 },
    explanation: { type: String, trim: true, maxlength: 1500, default: "" },
    sourceRef: { type: sourceRefSchema, default: () => ({}) },
  },
  { _id: false }
);

const learningQuizSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      refPath: "createdByModel",
      required: true,
    },
    createdByModel: {
      type: String,
      enum: ["Student", "Teacher", "Admin"],
      required: true,
    },
    userRole: {
      type: String,
      enum: ["student", "teacher", "admin"],
      required: true,
    },
    institutionCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    subject: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Subject",
      default: null,
    },
    subjectName: {
      type: String,
      trim: true,
      default: "",
    },
    documentIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "LearningDocument",
      },
    ],
    difficulty: {
      type: String,
      enum: QUIZ_DIFFICULTIES,
      default: "medium",
    },
    questionType: {
      type: String,
      enum: QUESTION_TYPES,
      default: "mcq",
    },
    language: {
      type: String,
      enum: SUPPORTED_LANGUAGES,
      default: "English",
    },
    totalQuestions: {
      type: Number,
      required: true,
      min: 1,
      max: 25,
    },
    questions: {
      type: [quizQuestionSchema],
      required: true,
    },
    // Teacher quiz publishing to assigned students
    isPublishedToStudents: {
      type: Boolean,
      default: false,
    },
    publishedAt: {
      type: Date,
      default: null,
    },
    publishedCohort: {
      course: { type: String, trim: true, default: "" },
      department: { type: String, trim: true, default: "" },
      academicYear: { type: String, trim: true, default: "" },
      semester: { type: String, trim: true, default: "" },
      section: { type: String, trim: true, default: "" },
    },
  },
  { timestamps: true }
);

learningQuizSchema.index({
  institutionCode: 1,
  createdBy: 1,
  userRole: 1,
  createdAt: -1,
});
learningQuizSchema.index({
  institutionCode: 1,
  isPublishedToStudents: 1,
  "publishedCohort.course": 1,
  "publishedCohort.academicYear": 1,
  "publishedCohort.semester": 1,
  "publishedCohort.section": 1,
  subject: 1,
});

const quizAttemptAnswerSchema = new mongoose.Schema(
  {
    questionIndex: { type: Number, required: true, min: 0 },
    studentAnswer: { type: String, trim: true, default: "", maxlength: 1500 },
    isCorrect: { type: Boolean, required: true },
    pointsEarned: { type: Number, min: 0, max: 1, default: 0 },
    correctAnswer: { type: String, trim: true, default: "" },
    explanation: { type: String, trim: true, default: "" },
    sourceRef: { type: sourceRefSchema, default: () => ({}) },
  },
  { _id: false }
);

const learningQuizAttemptSchema = new mongoose.Schema(
  {
    quiz: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "LearningQuiz",
      required: true,
    },
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: true,
    },
    institutionCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    score: { type: Number, required: true, min: 0 },
    totalQuestions: { type: Number, required: true, min: 1 },
    percentage: { type: Number, required: true, min: 0, max: 100 },
    answers: { type: [quizAttemptAnswerSchema], default: [] },
    submittedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

learningQuizAttemptSchema.index({ quiz: 1, student: 1, submittedAt: -1 });
learningQuizAttemptSchema.index({ student: 1, submittedAt: -1 });

const LearningQuiz =
  mongoose.models.LearningQuiz ||
  mongoose.model("LearningQuiz", learningQuizSchema);

const LearningQuizAttempt =
  mongoose.models.LearningQuizAttempt ||
  mongoose.model("LearningQuizAttempt", learningQuizAttemptSchema);

module.exports = LearningQuiz;
module.exports.LearningQuizAttempt = LearningQuizAttempt;
module.exports.QUIZ_DIFFICULTIES = QUIZ_DIFFICULTIES;
module.exports.QUESTION_TYPES = QUESTION_TYPES;