const crypto = require("crypto");
const mongoose = require("mongoose");
const SupportQuery = require("../models/SupportQuery");
const Admin = require("../models/Admin");
const Teacher = require("../models/Teacher");
const {
  QUERY_CATEGORIES,
  QUERY_PRIORITIES,
  QUERY_STATUSES,
} = require("../models/SupportQuery");
const {
  notifySupportQueryUpdate,
} = require("../services/supportQueryNotificationService");

const cleanText = (value, maxLength) => {
  if (typeof value !== "string") return "";
  return value
    .replace(/<[^>]*>?/gm, "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    .trim()
    .slice(0, maxLength);
};

const escapeRegex = (value) =>
  String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const generateUniqueQueryId = async () => {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const randomPart = crypto.randomBytes(3).toString("hex").toUpperCase();
    const candidate = `CCQ-${datePart}-${randomPart}`;
    const exists = await SupportQuery.exists({ queryId: candidate });
    if (!exists) return candidate;
  }
  return `CCQ-${datePart}-${Date.now().toString(36).toUpperCase()}`;
};

const resolveAuthorizedAdminScope = async (req) => {
  const adminId = req.admin?.id || req.user?.id;
  if (!adminId || !mongoose.Types.ObjectId.isValid(adminId)) {
    return null;
  }

  const admin = await Admin.findById(adminId)
    .select("name email role institutionCode status")
    .lean();

  if (!admin || admin.status !== "Active") {
    return null;
  }

  const scopedInstitution = String(admin.institutionCode || "")
    .trim()
    .toUpperCase();

  return {
    admin,
    scopedInstitution,
  };
};

// ==================================================
// PORTAL USER ENDPOINTS (Student / Teacher / Parent)
// ==================================================

// POST /api/support-queries
const createSupportQuery = async (req, res) => {
  try {
    const authUser = req.authUser;
    const category = cleanText(req.body?.category, 60);
    const subject = cleanText(req.body?.subject, 150);
    const description = cleanText(req.body?.description, 2000);
    const priority = cleanText(req.body?.priority || "Medium", 20);

    if (!QUERY_CATEGORIES.includes(category)) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid query category.",
      });
    }

    if (!subject || subject.length < 4) {
      return res.status(400).json({
        success: false,
        message: "Subject must be at least 4 characters long.",
      });
    }

    if (!description || description.length < 10) {
      return res.status(400).json({
        success: false,
        message: "Description must be at least 10 characters long.",
      });
    }

    if (!QUERY_PRIORITIES.includes(priority)) {
      return res.status(400).json({
        success: false,
        message: "Invalid priority value.",
      });
    }

    if (!authUser.institutionCode) {
      return res.status(400).json({
        success: false,
        message: "Your account is missing an institution code.",
      });
    }

    const queryId = await generateUniqueQueryId();
    const userCode =
      authUser.profile?.studentId || authUser.profile?.teacherId || "";

    const supportQuery = await SupportQuery.create({
      queryId,
      createdBy: {
        user: authUser.objectId,
        userModel: authUser.userModel,
        userCode,
        name: authUser.name,
        email: authUser.email,
        role: authUser.role,
      },
      institutionCode: authUser.institutionCode,
      category,
      subject,
      description,
      priority,
      status: "Pending",
    });

    return res.status(201).json({
      success: true,
      message: `Support query ${queryId} submitted successfully.`,
      query: supportQuery,
    });
  } catch (error) {
    console.error("Create support query error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to submit support query.",
    });
  }
};

// GET /api/support-queries/my
const getMySupportQueries = async (req, res) => {
  try {
    const authUser = req.authUser;
    const status = String(req.query?.status || "").trim();

    const filter = {
      "createdBy.user": authUser.objectId,
      "createdBy.role": authUser.role,
    };

    if (status && QUERY_STATUSES.includes(status)) {
      filter.status = status;
    }

    const queries = await SupportQuery.find(filter)
      .populate("assignedTeacher", "firstName lastName teacherId department")
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    return res.status(200).json({
      success: true,
      count: queries.length,
      queries,
    });
  } catch (error) {
    console.error("Get my support queries error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to load your support queries.",
    });
  }
};

// GET /api/support-queries/my/:id
const getMySupportQueryById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid query ID.",
      });
    }

    const query = await SupportQuery.findOne({
      _id: id,
      "createdBy.user": req.authUser.objectId,
      "createdBy.role": req.authUser.role,
    })
      .populate("assignedTeacher", "firstName lastName teacherId department")
      .lean();

    if (!query) {
      return res.status(404).json({
        success: false,
        message: "Support query not found.",
      });
    }

    return res.status(200).json({
      success: true,
      query,
    });
  } catch (error) {
    console.error("Get support query details error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to fetch query details.",
    });
  }
};

// PATCH /api/support-queries/my/:id/close
const closeMySupportQuery = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid query ID.",
      });
    }

    const query = await SupportQuery.findOne({
      _id: id,
      "createdBy.user": req.authUser.objectId,
      "createdBy.role": req.authUser.role,
    });

    if (!query) {
      return res.status(404).json({
        success: false,
        message: "Support query not found.",
      });
    }

    if (query.status === "Closed") {
      return res.status(200).json({
        success: true,
        message: "Query is already closed.",
        query,
      });
    }

    query.status = "Closed";
    await query.save();

    return res.status(200).json({
      success: true,
      message: "Query closed successfully.",
      query,
    });
  } catch (error) {
    console.error("Close support query error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to close support query.",
    });
  }
};

// ==================================================
// ADMIN ENDPOINTS (Institution-Scoped Management)
// ==================================================

// GET /api/admin/support-queries
const getAdminSupportQueries = async (req, res) => {
  try {
    const scope = await resolveAuthorizedAdminScope(req);
    if (!scope) {
      return res.status(403).json({
        success: false,
        message: "Active admin authorization required.",
      });
    }

    const { scopedInstitution } = scope;
    const {
      search = "",
      status = "",
      category = "",
      priority = "",
      role = "",
      institutionCode = "",
    } = req.query;

    const baseScopeFilter = {};
    if (scopedInstitution) {
      baseScopeFilter.institutionCode = scopedInstitution;
    } else if (institutionCode && String(institutionCode).trim()) {
      baseScopeFilter.institutionCode = String(institutionCode)
        .trim()
        .toUpperCase();
    }

    const listFilter = { ...baseScopeFilter };

    if (status && QUERY_STATUSES.includes(status)) {
      listFilter.status = status;
    }
    if (category && QUERY_CATEGORIES.includes(category)) {
      listFilter.category = category;
    }
    if (priority && QUERY_PRIORITIES.includes(priority)) {
      listFilter.priority = priority;
    }
    if (role && ["student", "teacher", "parent"].includes(role)) {
      listFilter["createdBy.role"] = role;
    }

    const trimmedSearch = String(search).trim();
    if (trimmedSearch) {
      const rx = new RegExp(escapeRegex(trimmedSearch), "i");
      listFilter.$or = [
        { queryId: rx },
        { subject: rx },
        { description: rx },
        { "createdBy.name": rx },
        { "createdBy.email": rx },
        { "createdBy.userCode": rx },
      ];
    }

    const [queries, summaryAgg] = await Promise.all([
      SupportQuery.find(listFilter)
        .populate("assignedTeacher", "firstName lastName teacherId department institutionCode")
        .populate("respondedBy", "name email")
        .sort({ createdAt: -1 })
        .limit(200)
        .lean(),
      SupportQuery.aggregate([
        { $match: baseScopeFilter },
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const summaryMap = summaryAgg.reduce((acc, row) => {
      acc[row._id] = row.count;
      return acc;
    }, {});

    const pending = summaryMap.Pending || 0;
    const inProgress = summaryMap["In Progress"] || 0;
    const resolved = summaryMap.Resolved || 0;
    const closed = summaryMap.Closed || 0;

    return res.status(200).json({
      success: true,
      authorizedInstitution: scopedInstitution || "ALL",
      summary: {
        total: pending + inProgress + resolved + closed,
        pending,
        inProgress,
        resolved,
        closed,
      },
      queries,
    });
  } catch (error) {
    console.error("Admin get support queries error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to fetch support queries.",
    });
  }
};

// GET /api/admin/support-queries/teachers
const getAdminAssignableTeachers = async (req, res) => {
  try {
    const scope = await resolveAuthorizedAdminScope(req);
    if (!scope) {
      return res.status(403).json({
        success: false,
        message: "Active admin authorization required.",
      });
    }

    const { scopedInstitution } = scope;
    const requestedInst = String(req.query?.institutionCode || "")
      .trim()
      .toUpperCase();

    const targetInst = scopedInstitution || requestedInst;

    const filter = { status: "Active" };
    if (targetInst) {
      filter.institutionCode = new RegExp(`^${escapeRegex(targetInst)}$`, "i");
    }

    const teachers = await Teacher.find(filter)
      .select("teacherId firstName lastName department institutionCode subjects")
      .sort({ firstName: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      teachers,
    });
  } catch (error) {
    console.error("Get assignable teachers error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to fetch active teachers.",
    });
  }
};

// PATCH /api/admin/support-queries/:id
const updateAdminSupportQuery = async (req, res) => {
  try {
    const scope = await resolveAuthorizedAdminScope(req);
    if (!scope) {
      return res.status(403).json({
        success: false,
        message: "Active admin authorization required.",
      });
    }

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid query ID.",
      });
    }

    const query = await SupportQuery.findById(id);
    if (!query) {
      return res.status(404).json({
        success: false,
        message: "Support query not found.",
      });
    }

    if (
      scope.scopedInstitution &&
      String(query.institutionCode).toUpperCase() !== scope.scopedInstitution
    ) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to manage queries outside your institution.",
      });
    }

    const previousStatus = query.status;
    const previousResponse = String(query.adminResponse || "");
    const previousTeacherId = query.assignedTeacher
      ? String(query.assignedTeacher)
      : "";

    const { status, adminResponse, assignedTeacherId } = req.body || {};

    if (status !== undefined) {
      if (!QUERY_STATUSES.includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid query status.",
        });
      }
      query.status = status;
      if (status === "Resolved" && !query.resolvedAt) {
        query.resolvedAt = new Date();
      }
    }

    if (adminResponse !== undefined) {
      const sanitizedResponse = cleanText(adminResponse, 2000);
      query.adminResponse = sanitizedResponse;
      if (sanitizedResponse) {
        query.respondedBy = scope.admin._id;
        query.respondedAt = new Date();
      }
    }

    if (assignedTeacherId !== undefined) {
      if (!assignedTeacherId) {
        query.assignedTeacher = null;
      } else {
        if (!mongoose.Types.ObjectId.isValid(assignedTeacherId)) {
          return res.status(400).json({
            success: false,
            message: "Invalid teacher ID.",
          });
        }

        const teacher = await Teacher.findById(assignedTeacherId).lean();
        if (!teacher || teacher.status !== "Active") {
          return res.status(400).json({
            success: false,
            message: "Selected teacher was not found or is inactive.",
          });
        }

        if (
          String(teacher.institutionCode || "").trim().toUpperCase() !==
          String(query.institutionCode || "").trim().toUpperCase()
        ) {
          return res.status(400).json({
            success: false,
            message:
              "Assigned teacher must belong to the same institution as the query.",
          });
        }

        query.assignedTeacher = teacher._id;
        if (query.status === "Pending" && status === undefined) {
          query.status = "In Progress";
        }
      }
    }

    await query.save();

    // Determine what changed and notify user / assigned teacher
    const statusChanged = query.status !== previousStatus;
    const responseChanged =
      String(query.adminResponse || "") !== previousResponse &&
      Boolean(String(query.adminResponse || "").trim());
    const newTeacherId = query.assignedTeacher
      ? String(query.assignedTeacher)
      : "";
    const teacherAssignedChanged = Boolean(
      newTeacherId && newTeacherId !== previousTeacherId
    );

    const notificationsSent = await notifySupportQueryUpdate({
      query,
      adminId: scope.admin._id,
      statusChanged,
      responseChanged,
      teacherAssignedChanged,
    });

    const updatedQuery = await SupportQuery.findById(query._id)
      .populate("assignedTeacher", "firstName lastName teacherId department institutionCode")
      .populate("respondedBy", "name email")
      .lean();

    return res.status(200).json({
      success: true,
      message: `Query ${query.queryId} updated successfully.`,
      notificationsSent,
      query: updatedQuery,
    });
  } catch (error) {
    console.error("Admin update support query error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to update support query.",
    });
  }
};

module.exports = {
  createSupportQuery,
  getMySupportQueries,
  getMySupportQueryById,
  closeMySupportQuery,
  getAdminSupportQueries,
  getAdminAssignableTeachers,
  updateAdminSupportQuery,
};