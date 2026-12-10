
const mongoose = require("mongoose");
const LearningDocument = require("../models/LearningDocument");
const DocumentChunk = require("../models/DocumentChunk");
const Student = require("../models/Student");
const { getLearningSettings } = require("../models/LearningSettings");

const escapeRegex = (val) =>
  String(val ?? "").trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const exactRegex = (val) => new RegExp(`^${escapeRegex(val)}$`, "i");

const normalizeLower = (val) => String(val ?? "").trim().toLowerCase();

/**
 * Strictly verify which Ready LearningDocument IDs an authenticated user may access.
 * - Students: their own private_student docs + teacher-indexed subject_students docs
 *   matching their exact institution, course, academicYear, semester, section, and selectedSubjects.
 * - Teachers: only documents they uploaded/indexed within their institution.
 */
const resolveAuthorizedLearningDocuments = async (
  learningUser,
  { requestedDocumentIds = [], subjectId = null } = {}
) => {
  const instCode = String(learningUser.institutionCode || "").trim().toUpperCase();
  if (!instCode) return [];

  let validRequestedIds = null;
  if (Array.isArray(requestedDocumentIds) && requestedDocumentIds.length > 0) {
    validRequestedIds = requestedDocumentIds
      .filter((id) => mongoose.Types.ObjectId.isValid(String(id)))
      .map((id) => new mongoose.Types.ObjectId(String(id)));

    if (validRequestedIds.length === 0) return [];
  }

  let baseQuery;

  if (learningUser.role === "student") {
    const student = await Student.findById(learningUser.objectId)
      .select(
        "institutionCode course academicYear semester section selectedSubjects status"
      )
      .lean();

    if (!student || student.status !== "Active") return [];

    const selectedSubjectIds = (student.selectedSubjects || []).filter((id) =>
      mongoose.Types.ObjectId.isValid(String(id))
    );

    const orConditions = [
      {
        uploadedBy: student._id,
        userRole: "student",
        visibility: "private_student",
      },
    ];

    if (selectedSubjectIds.length > 0) {
      orConditions.push({
        visibility: "subject_students",
        course: exactRegex(student.course),
        academicYear: exactRegex(student.academicYear),
        semester: exactRegex(student.semester),
        section: exactRegex(student.section),
        subject: { $in: selectedSubjectIds },
      });
    }

    baseQuery = {
      institutionCode: exactRegex(student.institutionCode),
      processingStatus: "Ready",
      $or: orConditions,
    };
  } else if (learningUser.role === "teacher") {
    baseQuery = {
      institutionCode: exactRegex(instCode),
      uploadedBy: learningUser.objectId,
      userRole: "teacher",
      processingStatus: "Ready",
    };
  } else {
    return [];
  }

  if (validRequestedIds) {
    baseQuery._id = { $in: validRequestedIds };
  }

  if (subjectId && mongoose.Types.ObjectId.isValid(String(subjectId))) {
    baseQuery.subject = new mongoose.Types.ObjectId(String(subjectId));
  }

  return LearningDocument.find(baseQuery)
    .select(
      "_id title originalFilename subject subjectName subjectCode totalPages totalChunks visibility accessScope uploadedBy"
    )
    .lean();
};

/**
 * Retrieve top-K relevant document chunks via MongoDB Atlas Vector Search ($vectorSearch).
 * Authorization is enforced BEFORE and DURING vector search via pre-filters.
 */
const searchAuthorizedChunks = async ({
  learningUser,
  queryEmbedding,
  requestedDocumentIds = [],
  subjectId = null,
  topK = null,
  minScore = null,
}) => {
  const authorizedDocs = await resolveAuthorizedLearningDocuments(learningUser, {
    requestedDocumentIds,
    subjectId,
  });

  if (!authorizedDocs.length) {
    return {
      authorizedDocs: [],
      chunks: [],
    };
  }

  const settings = await getLearningSettings(learningUser.institutionCode);
  const effectiveTopK = Math.min(
    Math.max(Number(topK || settings.retrievalTopK || 5), 1),
    20
  );
  const effectiveMinScore =
    minScore !== null && minScore !== undefined
      ? Number(minScore)
      : Number(settings.minSimilarityScore ?? 0.62);

  const authorizedDocIds = authorizedDocs.map((d) => d._id);
  const authorizedIdSet = new Set(authorizedDocIds.map((id) => String(id)));
  const docById = new Map(authorizedDocs.map((d) => [String(d._id), d]));

  const indexName =
    String(process.env.VECTOR_SEARCH_INDEX_NAME || "learning_chunks_vector_index").trim();
  const instUpper = String(learningUser.institutionCode || "")
    .trim()
    .toUpperCase();

  // Atlas Vector Search pre-filter enforces tenant, status, and authorized document IDs
  const vectorFilter = {
  institutionCode: { $eq: instUpper },
  status: { $eq: "Ready" },
  documentId: { $in: authorizedDocIds },
};

if (subjectId && mongoose.Types.ObjectId.isValid(String(subjectId))) {
  vectorFilter.subjectId = {
    $eq: new mongoose.Types.ObjectId(String(subjectId))
  };
}

  const numCandidates = Math.max(effectiveTopK * 15, 60);

  let rawResults;
  try {
    rawResults = await DocumentChunk.aggregate([
      {
        $vectorSearch: {
          index: indexName,
          path: "embedding",
          queryVector: queryEmbedding,
          numCandidates,
          limit: effectiveTopK,
          filter: vectorFilter,
        },
      },
      {
        // Defense-in-depth post-match verification
        $match: {
          institutionCode: instUpper,
          documentId: { $in: authorizedDocIds },
          status: "Ready",
        },
      },
      {
        $project: {
          _id: 1,
          documentId: 1,
          chunkIndex: 1,
          chunkText: 1,
          pageNumber: 1,
          pageRange: 1,
          subjectId: 1,
          subjectName: 1,
          institutionCode: 1,
          ownerId: 1,
          visibility: 1,
          score: { $meta: "vectorSearchScore" },
        },
      },
    ]);
  } catch (err) {
    const msg = String(err?.message || "").toLowerCase();
    if (msg.includes("vectorsearch") || msg.includes("index")) {
      const indexErr = new Error(
        `MongoDB Atlas Vector Search index "${indexName}" is not configured or not active yet.`
      );
      indexErr.statusCode = 503;
      throw indexErr;
    }
    throw err;
  }

  // Filter out weak scores and verify document authorization in application memory
  const verifiedChunks = rawResults
    .filter((chunk) => {
      if (!authorizedIdSet.has(String(chunk.documentId))) return false;
      if (normalizeLower(chunk.institutionCode) !== normalizeLower(instUpper)) {
        return false;
      }
      return Number(chunk.score || 0) >= effectiveMinScore;
    })
    .map((chunk) => {
      const parentDoc = docById.get(String(chunk.documentId));
      return {
        ...chunk,
        documentTitle: parentDoc?.title || "Study Document",
        originalFilename: parentDoc?.originalFilename || "",
        score: Number(Number(chunk.score || 0).toFixed(4)),
      };
    });

  return {
    authorizedDocs,
    chunks: verifiedChunks,
  };
};

module.exports = {
  resolveAuthorizedLearningDocuments,
  searchAuthorizedChunks,
};