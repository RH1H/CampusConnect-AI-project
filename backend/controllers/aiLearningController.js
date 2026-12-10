const mongoose = require("mongoose");

const Admin = require("../models/Admin");
const LearningConversation = require("../models/LearningConversation");
const LearningDocument = require("../models/LearningDocument");
const DocumentChunk = require("../models/DocumentChunk");
const LearningQuiz = require("../models/LearningQuiz");
const { LearningQuizAttempt } = require("../models/LearningQuiz");
const LearningFlashcard = require("../models/LearningFlashcard");
const LearningSettings = require("../models/LearningSettings");
const { getLearningSettings } = require("../models/LearningSettings");
const LearningUsage = require("../models/LearningUsage");
const Student = require("../models/Student");
const ragService = require("../services/ragService");
const learningQuizService = require("../services/learningQuizService");

const escapeRegex = (val) =>
  String(val ?? "").trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const exactRegex = (val) => new RegExp(`^${escapeRegex(val)}$`, "i");

const normalizeLower = (val) => String(val ?? "").trim().toLowerCase();

const handleServiceError = (res, error, fallbackMessage) => {
  const status = Number(error?.statusCode || error?.status || 500);
  console.error(`${fallbackMessage}:`, error?.message || error);

  // Return the actual error message for client errors or explicit 503 service unavailable errors
  if ((status >= 400 && status < 500) || status === 503) {
    return res.status(status).json({
      success: false,
      message: error.message || fallbackMessage,
    });
  }

  return res.status(500).json({
    success: false,
    message: error.message || fallbackMessage,
  });
};

// ==========================================
// Q&A & SEMANTIC SEARCH (BATCH 1)
// ==========================================

const askQuestion = async (req, res) => {
  try {
    const {
      question,
      documentIds = [],
      subjectId = null,
      conversationId = null,
      language = "English",
    } = req.body || {};

    const result = await ragService.askQuestionWithRag({
      learningUser: req.learningUser,
      question,
      documentIds,
      subjectId,
      conversationId,
      language,
    });

    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return handleServiceError(res, error, "Failed to process AI learning question.");
  }
};

const searchDocuments = async (req, res) => {
  try {
    const { query, documentIds = [], subjectId = null, topK = 5 } = req.body || {};
    const result = await ragService.semanticSearchDocuments({
      learningUser: req.learningUser,
      query,
      documentIds,
      subjectId,
      topK,
    });
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return handleServiceError(res, error, "Failed to execute semantic search.");
  }
};

// ==========================================
// SUMMARIZATION, EXPLANATION, EXAM PREP
// ==========================================

const summarizeDocument = async (req, res) => {
  try {
    const {
      documentIds = [],
      subjectId = null,
      summaryType = "detailed",
      language = "English",
    } = req.body || {};

    const result = await ragService.summarizeDocuments({
      learningUser: req.learningUser,
      documentIds,
      subjectId,
      summaryType,
      language,
    });

    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return handleServiceError(res, error, "Failed to generate document summary.");
  }
};

const explainConcept = async (req, res) => {
  try {
    const {
      concept,
      documentIds = [],
      subjectId = null,
      conversationId = null,
      language = "English",
    } = req.body || {};

    const result = await ragService.explainConcept({
      learningUser: req.learningUser,
      concept,
      documentIds,
      subjectId,
      conversationId,
      language,
    });

    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return handleServiceError(res, error, "Failed to generate concept explanation.");
  }
};

const generateExamPrep = async (req, res) => {
  try {
    const {
      documentIds = [],
      subjectId = null,
      prepType = "important_questions",
      language = "English",
    } = req.body || {};

    const result = await ragService.generateExamPreparation({
      learningUser: req.learningUser,
      documentIds,
      subjectId,
      prepType,
      language,
    });

    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return handleServiceError(
      res,
      error,
      "Failed to generate exam preparation material."
    );
  }
};

// ==========================================
// QUIZ GENERATOR, SUBMISSION & PUBLISHING
// ==========================================

const generateQuiz = async (req, res) => {
  try {
    const {
      documentIds = [],
      subjectId = null,
      questionCount = 5,
      difficulty = "medium",
      questionType = "mcq",
      language = "English",
      title = "",
    } = req.body || {};

    const quiz = await learningQuizService.generateQuizFromDocuments({
      learningUser: req.learningUser,
      documentIds,
      subjectId,
      questionCount,
      difficulty,
      questionType,
      language,
      title,
    });

    return res.status(201).json({
      success: true,
      message: "Practice quiz generated successfully.",
      quiz: learningQuizService.sanitizeQuizForViewer(
        quiz.toObject(),
        req.learningUser
      ),
    });
  } catch (error) {
    return handleServiceError(res, error, "Failed to generate AI quiz.");
  }
};

const getQuizzes = async (req, res) => {
  try {
    const user = req.learningUser;
    let filter = { institutionCode: exactRegex(user.institutionCode) };

    if (user.role === "teacher") {
      filter.createdBy = user.objectId;
      filter.userRole = "teacher";
    } else if (user.role === "student") {
      const student = await Student.findById(user.objectId)
        .select("course academicYear semester section selectedSubjects status")
        .lean();

      if (!student || student.status !== "Active") {
        return res.status(403).json({
          success: false,
          message: "Active student account required.",
        });
      }

      const enrolledIds = (student.selectedSubjects || []).filter((id) =>
        mongoose.Types.ObjectId.isValid(String(id))
      );

      filter.$or = [
        { createdBy: user.objectId, userRole: "student" },
        {
          isPublishedToStudents: true,
          "publishedCohort.course": exactRegex(student.course),
          "publishedCohort.academicYear": exactRegex(student.academicYear),
          "publishedCohort.semester": exactRegex(student.semester),
          "publishedCohort.section": exactRegex(student.section),
          ...(enrolledIds.length > 0
            ? { $or: [{ subject: null }, { subject: { $in: enrolledIds } }] }
            : { subject: null }),
        },
      ];
    }

    const quizzes = await LearningQuiz.find(filter)
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    const quizIds = quizzes.map((q) => q._id);
    const attempts =
      user.role === "student" && quizIds.length
        ? await LearningQuizAttempt.find({
            quiz: { $in: quizIds },
            student: user.objectId,
          })
            .select("quiz score totalQuestions percentage submittedAt")
            .sort({ submittedAt: -1 })
            .lean()
        : [];

    const latestAttemptByQuiz = new Map();
    for (const att of attempts) {
      const k = String(att.quiz);
      if (!latestAttemptByQuiz.has(k)) latestAttemptByQuiz.set(k, att);
    }

    const formatted = quizzes.map((q) => ({
      ...learningQuizService.sanitizeQuizForViewer(q, user),
      latestAttempt: latestAttemptByQuiz.get(String(q._id)) || null,
    }));

    return res.status(200).json({
      success: true,
      count: formatted.length,
      quizzes: formatted,
    });
  } catch (error) {
    console.error("Get learning quizzes error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load learning quizzes.",
    });
  }
};

const getQuizById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid quiz ID." });
    }

    const quiz = await LearningQuiz.findById(id).lean();
    if (!quiz) {
      return res.status(404).json({ success: false, message: "Quiz not found." });
    }

    const user = req.learningUser;
    if (normalizeLower(quiz.institutionCode) !== normalizeLower(user.institutionCode)) {
      return res.status(403).json({ success: false, message: "Access denied." });
    }

    const isCreator = String(quiz.createdBy) === String(user.objectId);
    if (!isCreator && !(user.role === "student" && quiz.isPublishedToStudents)) {
      return res.status(403).json({ success: false, message: "Access denied." });
    }

    return res.status(200).json({
      success: true,
      quiz: learningQuizService.sanitizeQuizForViewer(quiz, user),
    });
  } catch (error) {
    console.error("Get quiz by ID error:", error);
    return res.status(500).json({ success: false, message: "Failed to load quiz." });
  }
};

const submitQuiz = async (req, res) => {
  try {
    const { id } = req.params;
    const { answers = [] } = req.body || {};

    const result = await learningQuizService.gradeQuizSubmission({
      learningUser: req.learningUser,
      quizId: id,
      answers,
    });

    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return handleServiceError(res, error, "Failed to submit quiz answers.");
  }
};

const publishQuiz = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      title,
      questions,
      course,
      department,
      academicYear,
      semester,
      section,
      subjectName,
    } = req.body || {};

    const outcome = await learningQuizService.publishTeacherQuiz({
      learningUser: req.learningUser,
      quizId: id,
      title,
      questions,
      course,
      department,
      academicYear,
      semester,
      section,
      subjectName,
    });

    return res.status(200).json({
      success: true,
      message: "Practice quiz published to assigned students.",
      ...outcome,
    });
  } catch (error) {
    return handleServiceError(res, error, "Failed to publish practice quiz.");
  }
};

// ==========================================
// FLASHCARDS
// ==========================================

const generateFlashcards = async (req, res) => {
  try {
    const {
      documentIds = [],
      subjectId = null,
      cardCount = 10,
      title = "",
      language = "English",
    } = req.body || {};

    const flashcardSet = await ragService.generateFlashcards({
      learningUser: req.learningUser,
      documentIds,
      subjectId,
      cardCount,
      title,
      language,
    });

    return res.status(201).json({
      success: true,
      message: "Flashcards generated and saved.",
      flashcardSet,
    });
  } catch (error) {
    return handleServiceError(res, error, "Failed to generate flashcards.");
  }
};

const getFlashcardSets = async (req, res) => {
  try {
    const user = req.learningUser;
    const sets = await LearningFlashcard.find({
      user: user.objectId,
      userRole: user.role,
      institutionCode: exactRegex(user.institutionCode),
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    return res.status(200).json({
      success: true,
      count: sets.length,
      flashcardSets: sets,
    });
  } catch (error) {
    console.error("Get flashcards error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load flashcard sets.",
    });
  }
};

const toggleFlashcardLearned = async (req, res) => {
  try {
    const { id, cardIndex } = req.params;
    const { learned = true } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid flashcard set ID." });
    }

    const setDoc = await LearningFlashcard.findOne({
      _id: id,
      user: req.learningUser.objectId,
      userRole: req.learningUser.role,
    });

    if (!setDoc) {
      return res.status(404).json({ success: false, message: "Flashcard set not found." });
    }

    const idx = Number(cardIndex);
    const card = setDoc.cards.find((c) => c.cardIndex === idx);
    if (!card) {
      return res.status(404).json({ success: false, message: "Flashcard not found." });
    }

    card.learned = Boolean(learned);
    card.learnedAt = card.learned ? new Date() : null;
    setDoc.learnedCount = setDoc.cards.filter((c) => c.learned).length;
    await setDoc.save();

    return res.status(200).json({
      success: true,
      flashcardSet: setDoc,
    });
  } catch (error) {
    console.error("Toggle flashcard learned error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update flashcard status.",
    });
  }
};

const deleteFlashcardSet = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid flashcard set ID." });
    }

    const deleted = await LearningFlashcard.findOneAndDelete({
      _id: id,
      user: req.learningUser.objectId,
      userRole: req.learningUser.role,
    });

    if (!deleted) {
      return res.status(404).json({ success: false, message: "Flashcard set not found." });
    }

    return res.status(200).json({
      success: true,
      message: "Flashcard set deleted.",
    });
  } catch (error) {
    console.error("Delete flashcard set error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to delete flashcard set.",
    });
  }
};

// ==========================================
// CONVERSATIONS (BATCH 1)
// ==========================================

const getConversations = async (req, res) => {
  try {
    const user = req.learningUser;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(Math.max(1, parseInt(req.query.limit, 10) || 20), 50);
    const skip = (page - 1) * limit;

    const filter = {
      user: user.objectId,
      userRole: user.role,
      institutionCode: user.institutionCode,
    };

    const [conversations, total] = await Promise.all([
      LearningConversation.find(filter)
        .select("_id title documentIds subjectId language lastMessageAt createdAt messages")
        .populate("documentIds", "title fileType")
        .sort({ lastMessageAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      LearningConversation.countDocuments(filter),
    ]);

    const formatted = conversations.map((c) => {
      const msgs = Array.isArray(c.messages) ? c.messages : [];
      const lastMsg = msgs.length > 0 ? msgs[msgs.length - 1] : null;
      return {
        _id: c._id,
        title: c.title,
        documentIds: c.documentIds,
        subjectId: c.subjectId,
        language: c.language,
        messageCount: msgs.length,
        lastMessagePreview: lastMsg ? String(lastMsg.content).slice(0, 120) : "",
        lastMessageAt: c.lastMessageAt,
        createdAt: c.createdAt,
      };
    });

    return res.status(200).json({
      success: true,
      page,
      limit,
      total,
      hasMore: total > skip + formatted.length,
      conversations: formatted,
    });
  } catch (error) {
    console.error("Get learning conversations error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load learning conversations.",
    });
  }
};

const getConversationById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid conversation ID." });
    }

    const conversation = await LearningConversation.findOne({
      _id: id,
      user: req.learningUser.objectId,
      userRole: req.learningUser.role,
    })
      .populate("documentIds", "title originalFilename fileType subjectName")
      .lean();

    if (!conversation) {
      return res.status(404).json({ success: false, message: "Conversation not found." });
    }

    return res.status(200).json({ success: true, conversation });
  } catch (error) {
    console.error("Get learning conversation by ID error:", error);
    return res.status(500).json({ success: false, message: "Failed to load conversation." });
  }
};

const deleteConversation = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid conversation ID." });
    }

    const deleted = await LearningConversation.findOneAndDelete({
      _id: id,
      user: req.learningUser.objectId,
      userRole: req.learningUser.role,
    });

    if (!deleted) {
      return res.status(404).json({ success: false, message: "Conversation not found." });
    }

    return res.status(200).json({ success: true, message: "Conversation deleted successfully." });
  } catch (error) {
    console.error("Delete learning conversation error:", error);
    return res.status(500).json({ success: false, message: "Failed to delete conversation." });
  }
};

// ==========================================
// ADMIN AI LEARNING ANALYTICS & SETTINGS
// ==========================================

const resolveAdminInstitution = async (req) => {
  const adminId = req.admin?.id || req.user?.id || req.learningUser?.objectId;
  if (!adminId || !mongoose.Types.ObjectId.isValid(adminId)) return null;
  const admin = await Admin.findById(adminId)
    .select("institutionCode status role")
    .lean();
  if (!admin || admin.status !== "Active") return null;
  return String(admin.institutionCode || "").trim().toUpperCase();
};

/**
 * GET /api/learning/admin/analytics
 * Strictly aggregated counts & metrics — NEVER exposes private student document text or chat history.
 */
const getAdminLearningAnalytics = async (req, res) => {
  try {
    const scopedInst = await resolveAdminInstitution(req);
    if (scopedInst === null) {
      return res.status(403).json({
        success: false,
        message: "Active admin authorization required.",
      });
    }

    const requestedInst = String(req.query?.institutionCode || "")
      .trim()
      .toUpperCase();
    const effectiveInst =
      scopedInst || (requestedInst && requestedInst !== "ALL" ? requestedInst : "");

    const instMatch = effectiveInst ? { institutionCode: effectiveInst } : {};

    const [
      docStatusAgg,
      totalChunks,
      totalConversations,
      quizStatsAgg,
      totalQuizAttempts,
      totalFlashcardSets,
      usageTotalsAgg,
      institutionUsageAgg,
      subjectUsageAgg,
    ] = await Promise.all([
      LearningDocument.aggregate([
        { $match: instMatch },
        { $group: { _id: "$processingStatus", count: { $sum: 1 } } },
      ]),
      DocumentChunk.countDocuments(instMatch),
      LearningConversation.countDocuments(instMatch),
      LearningQuiz.aggregate([
        { $match: instMatch },
        {
          $group: {
            _id: null,
            totalQuizzes: { $sum: 1 },
            publishedQuizzes: {
              $sum: { $cond: ["$isPublishedToStudents", 1, 0] },
            },
          },
        },
      ]),
      LearningQuizAttempt.countDocuments(instMatch),
      LearningFlashcard.countDocuments(instMatch),
      LearningUsage.aggregate([
        { $match: instMatch },
        {
          $group: {
            _id: null,
            totalAiRequests: { $sum: "$aiRequestsCount" },
            totalEmbeddingCalls: { $sum: "$embeddingCallsCount" },
            totalEmbeddedChunks: { $sum: "$embeddedChunksCount" },
            totalQuizGenerated: { $sum: "$quizGeneratedCount" },
            totalEstimatedTokens: { $sum: "$estimatedTokensUsed" },
          },
        },
      ]),
      LearningDocument.aggregate([
        { $match: instMatch },
        {
          $group: {
            _id: "$institutionCode",
            totalDocuments: { $sum: 1 },
            readyDocuments: {
              $sum: { $cond: [{ $eq: ["$processingStatus", "Ready"] }, 1, 0] },
            },
            failedDocuments: {
              $sum: { $cond: [{ $eq: ["$processingStatus", "Failed"] }, 1, 0] },
            },
            totalChunks: { $sum: "$totalChunks" },
          },
        },
        { $sort: { totalDocuments: -1 } },
      ]),
      LearningDocument.aggregate([
        { $match: { ...instMatch, subject: { $ne: null } } },
        {
          $group: {
            _id: "$subject",
            subjectName: { $first: "$subjectName" },
            subjectCode: { $first: "$subjectCode" },
            documentCount: { $sum: 1 },
            totalChunks: { $sum: "$totalChunks" },
          },
        },
        { $sort: { documentCount: -1 } },
        { $limit: 25 },
      ]),
    ]);

    const statusMap = docStatusAgg.reduce((acc, r) => {
      acc[r._id] = r.count;
      return acc;
    }, {});

    const readyCount = statusMap.Ready || 0;
    const failedCount = statusMap.Failed || 0;
    const pendingCount = statusMap.Pending || 0;
    const processingCount = statusMap.Processing || 0;
    const totalDocs = readyCount + failedCount + pendingCount + processingCount;
    const completedTotal = readyCount + failedCount;
    const successRate =
      completedTotal > 0
        ? Number(((readyCount / completedTotal) * 100).toFixed(2))
        : 0;

    const usageRow = usageTotalsAgg[0] || {};
    const quizRow = quizStatsAgg[0] || {};

    return res.status(200).json({
      success: true,
      authorizedInstitution: scopedInst || "ALL",
      analytics: {
        totalDocuments: totalDocs,
        totalIndexedDocuments: readyCount,
        pendingDocuments: pendingCount,
        processingDocuments: processingCount,
        failedDocumentCount: failedCount,
        processingSuccessRate: successRate,
        totalProcessedChunks: totalChunks,
        totalConversations,
        quizGenerationCount: quizRow.totalQuizzes || 0,
        publishedQuizzesCount: quizRow.publishedQuizzes || 0,
        totalQuizAttempts,
        totalFlashcardSets,
        aiApiUsage: {
          totalAiRequests: usageRow.totalAiRequests || 0,
          totalEmbeddingCalls: usageRow.totalEmbeddingCalls || 0,
          totalEmbeddedChunks: usageRow.totalEmbeddedChunks || 0,
          totalQuizGenerated: usageRow.totalQuizGenerated || 0,
          totalEstimatedTokens: usageRow.totalEstimatedTokens || 0,
        },
        institutionWiseUsage: institutionUsageAgg.map((row) => ({
          institutionCode: row._id,
          totalDocuments: row.totalDocuments,
          readyDocuments: row.readyDocuments,
          failedDocuments: row.failedDocuments,
          totalChunks: row.totalChunks,
        })),
        subjectWiseUsage: subjectUsageAgg.map((row) => ({
          subjectId: row._id,
          subjectName: row.subjectName || "Unnamed Subject",
          subjectCode: row.subjectCode || "",
          documentCount: row.documentCount,
          totalChunks: row.totalChunks,
        })),
      },
    });
  } catch (error) {
    console.error("Get admin AI learning analytics error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load AI learning analytics.",
    });
  }
};

/**
 * GET /api/learning/admin/settings
 */
const getAdminLearningSettings = async (req, res) => {
  try {
    const scopedInst = await resolveAdminInstitution(req);
    if (scopedInst === null) {
      return res.status(403).json({
        success: false,
        message: "Active admin authorization required.",
      });
    }

    const requestedInst = String(req.query?.institutionCode || "")
      .trim()
      .toUpperCase();
    const targetInst = scopedInst || requestedInst || "GLOBAL";

    const settings = await getLearningSettings(targetInst);
    return res.status(200).json({ success: true, settings });
  } catch (error) {
    console.error("Get admin learning settings error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load AI learning settings.",
    });
  }
};

/**
 * PATCH /api/learning/admin/settings
 */
const updateAdminLearningSettings = async (req, res) => {
  try {
    const scopedInst = await resolveAdminInstitution(req);
    if (scopedInst === null) {
      return res.status(403).json({
        success: false,
        message: "Active admin authorization required.",
      });
    }

    const requestedInst = String(req.body?.institutionCode || "")
      .trim()
      .toUpperCase();
    const targetInst = scopedInst || requestedInst || "GLOBAL";

    const {
      maxUploadSizeMb,
      maxDocumentsPerUser,
      dailyAiRequestLimit,
      chunkSizeTokens,
      chunkOverlapTokens,
      retrievalTopK,
      minSimilarityScore,
      enabledFeatures,
    } = req.body || {};

    const doc =
      (await LearningSettings.findOne({ institutionCode: targetInst })) ||
      new LearningSettings({ institutionCode: targetInst });

    if (maxUploadSizeMb !== undefined) doc.maxUploadSizeMb = Number(maxUploadSizeMb);
    if (maxDocumentsPerUser !== undefined) {
      doc.maxDocumentsPerUser = Number(maxDocumentsPerUser);
    }
    if (dailyAiRequestLimit !== undefined) {
      doc.dailyAiRequestLimit = Number(dailyAiRequestLimit);
    }
    if (chunkSizeTokens !== undefined) doc.chunkSizeTokens = Number(chunkSizeTokens);
    if (chunkOverlapTokens !== undefined) {
      doc.chunkOverlapTokens = Number(chunkOverlapTokens);
    }
    if (retrievalTopK !== undefined) doc.retrievalTopK = Number(retrievalTopK);
    if (minSimilarityScore !== undefined) {
      doc.minSimilarityScore = Number(minSimilarityScore);
    }

    if (enabledFeatures && typeof enabledFeatures === "object") {
      const featureKeys = [
        "qa",
        "summarization",
        "conceptExplanation",
        "quizGenerator",
        "flashcards",
        "examPreparation",
        "multilingual",
      ];
      for (const k of featureKeys) {
        if (enabledFeatures[k] !== undefined) {
          doc.enabledFeatures[k] = Boolean(enabledFeatures[k]);
        }
      }
    }

    doc.updatedBy = req.learningUser.objectId;
    await doc.save();

    return res.status(200).json({
      success: true,
      message: "AI Learning settings updated successfully.",
      settings: doc,
    });
  } catch (error) {
    console.error("Update admin learning settings error:", error);
    if (error.name === "ValidationError") {
      return res.status(400).json({ success: false, message: error.message });
    }
    return res.status(500).json({
      success: false,
      message: "Failed to save AI learning settings.",
    });
  }
};

module.exports = {
  askQuestion,
  searchDocuments,
  summarizeDocument,
  explainConcept,
  generateExamPrep,
  generateQuiz,
  getQuizzes,
  getQuizById,
  submitQuiz,
  publishQuiz,
  generateFlashcards,
  getFlashcardSets,
  toggleFlashcardLearned,
  deleteFlashcardSet,
  getConversations,
  getConversationById,
  deleteConversation,
  getAdminLearningAnalytics,
  getAdminLearningSettings,
  updateAdminLearningSettings,
};