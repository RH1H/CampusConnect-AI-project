const ChatHistory = require("../models/ChatHistory");
const { generateChatbotReply } = require("../services/geminiService");
const {
  sanitizeMessage,
  isSuspiciousRequest,
  getRoleWelcome,
  detectIntent,
  getAttendanceReply,
  getAssignmentsReply,
  getResultsReply,
  getTimetableReply,
  getNotificationsReply,
  getPredefinedFaqResponse,
} = require("../services/chatbotDataService");

const MAX_STORED_MESSAGES = 40;

const appendChatHistory = async (authUser, userMessage, botPayload) => {
  try {
    await ChatHistory.findOneAndUpdate(
      { user: authUser.objectId, role: authUser.role },
      {
        $setOnInsert: {
          user: authUser.objectId,
          userModel: authUser.userModel,
          role: authUser.role,
          institutionCode: authUser.institutionCode,
        },
        $push: {
          messages: {
            $each: [
              {
                sender: "user",
                text: userMessage,
                intent: botPayload.intent,
                source: "system",
                suggestRaiseQuery: false,
                createdAt: new Date(),
              },
              {
                sender: "bot",
                text: botPayload.reply,
                intent: botPayload.intent,
                source: botPayload.source,
                suggestRaiseQuery: Boolean(botPayload.suggestRaiseQuery),
                createdAt: new Date(),
              },
            ],
            $slice: -MAX_STORED_MESSAGES,
          },
        },
      },
      { upsert: true, new: true }
    );
  } catch (err) {
    // Chat history failure should never break chatbot replies
    console.error("ChatHistory save error:", err.message);
  }
};

// GET /api/chatbot/welcome
const getWelcome = async (req, res) => {
  const welcome = getRoleWelcome(req.authUser);
  return res.status(200).json({
    success: true,
    role: req.authUser.role,
    userName: req.authUser.name,
    ...welcome,
  });
};

// GET /api/chatbot/history
const getHistory = async (req, res) => {
  try {
    const history = await ChatHistory.findOne({
      user: req.authUser.objectId,
      role: req.authUser.role,
    }).lean();

    return res.status(200).json({
      success: true,
      messages: history?.messages || [],
    });
  } catch (error) {
    console.error("Get chat history error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to load chat history.",
    });
  }
};

// DELETE /api/chatbot/history
const clearHistory = async (req, res) => {
  try {
    await ChatHistory.deleteOne({
      user: req.authUser.objectId,
      role: req.authUser.role,
    });

    return res.status(200).json({
      success: true,
      message: "Chat history cleared.",
    });
  } catch (error) {
    console.error("Clear chat history error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to clear chat history.",
    });
  }
};

// POST /api/chatbot/message
const sendMessage = async (req, res) => {
  try {
    const cleanMessage = sanitizeMessage(req.body?.message);

    if (!cleanMessage) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid message (up to 500 characters).",
      });
    }

    if (isSuspiciousRequest(cleanMessage)) {
      const blockedPayload = {
        reply:
          "For privacy and security reasons, I can only share information authorized for your own account. Please use 'Raise a Query' if you need administrative assistance.",
        intent: "security_blocked",
        source: "system",
        suggestRaiseQuery: true,
      };
      await appendChatHistory(req.authUser, cleanMessage, blockedPayload);
      return res.status(200).json({
        success: true,
        ...blockedPayload,
        timestamp: new Date().toISOString(),
      });
    }

    const intent = detectIntent(cleanMessage);
    let result = null;
    let source = "database";

    // 1. Real DB queries for personal academic records
    if (intent === "attendance") {
      result = await getAttendanceReply(req.authUser);
    } else if (intent === "assignments") {
      result = await getAssignmentsReply(req.authUser);
    } else if (intent === "results") {
      result = await getResultsReply(req.authUser);
    } else if (intent === "timetable") {
      result = await getTimetableReply(req.authUser);
    } else if (intent === "notifications") {
      result = await getNotificationsReply(req.authUser);
    } else if (
      intent === "account_login" ||
      intent === "navigation" ||
      intent === "raise_query"
    ) {
      result = getPredefinedFaqResponse(intent, req.authUser.role);
      source = "faq";
    } else {
      // 2. General / academic questions -> Gemini API with FAQ fallback
      const existingHistory = await ChatHistory.findOne({
        user: req.authUser.objectId,
        role: req.authUser.role,
      })
        .select("messages")
        .lean();

      const recentGeneralTurns = (existingHistory?.messages || [])
        .filter((m) => m.intent === "general")
        .slice(-4);

      const aiResponse = await generateChatbotReply({
        message: cleanMessage,
        role: req.authUser.role,
        recentTurns: recentGeneralTurns,
      });

      if (aiResponse.ok) {
        result = {
          reply: aiResponse.text,
          suggestRaiseQuery: false,
        };
        source = "gemini";
      } else {
        result = getPredefinedFaqResponse("general", req.authUser.role);
        source = "fallback";
      }
    }

    const responsePayload = {
      reply: result.reply,
      intent,
      source,
      suggestRaiseQuery: Boolean(result.suggestRaiseQuery),
    };

    await appendChatHistory(req.authUser, cleanMessage, responsePayload);

    return res.status(200).json({
      success: true,
      ...responsePayload,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Chatbot controller error:", error);
    return res.status(500).json({
      success: false,
      message: "Chatbot service encountered an error. Please try again or raise a query.",
    });
  }
};

module.exports = {
  getWelcome,
  getHistory,
  clearHistory,
  sendMessage,
};