
const crypto = require("crypto");
const fs = require("fs");
const { PDFParse } = require("pdf-parse");
const mammoth = require("mammoth");

const LearningDocument = require("../models/LearningDocument");
const DocumentChunk = require("../models/DocumentChunk");
const { getLearningSettings } = require("../models/LearningSettings");
const { resolveLearningFilePath } = require("../middleware/learningUpload");
const { resolvePrivateFilePath } = require("../middleware/studyMaterialUpload");
const {
  EMBEDDING_MODEL,
  EMBEDDING_DIMENSIONS,
  EMBEDDING_VERSION,
  embedDocumentChunks,
} = require("./embeddingService");

const CONCURRENCY_LIMIT = Math.max(
  1,
  Number(process.env.LEARNING_CONCURRENCY_LIMIT || 2)
);
const MAX_PAGES = Math.max(50, Number(process.env.LEARNING_MAX_PAGES || 400));
const MAX_CHUNKS_PER_DOC = Math.max(
  50,
  Number(process.env.LEARNING_MAX_CHUNKS_PER_DOC || 600)
);

// Bounded persistent job queue backed by MongoDB LearningDocument status
const pendingQueue = [];
const queuedDocIds = new Set();
let activeWorkers = 0;

const computeSha256 = (bufferOrString) =>
  crypto.createHash("sha256").update(bufferOrString).digest("hex");

const resolveDocumentBufferPath = (doc) => {
  if (doc.storageLocation === "study_material_private") {
    return resolvePrivateFilePath(doc.fileStorageKey);
  }
  return resolveLearningFilePath(doc.fileStorageKey);
};

const normalizeExtractedText = (text) =>
  String(text || "")
    .replace(/\r\n/g, "\n")
    .replace(/\u0000/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

/**
 * Extract page-preserving text from PDF, DOCX, or TXT without fabricating content.
 */
const extractPagesFromFile = async (filePath, fileType) => {
  const buffer = await fs.promises.readFile(filePath);
  const contentHash = computeSha256(buffer);

  if (buffer.length === 0) {
    throw new Error("The document file is empty.");
  }

  if (fileType === "txt") {
    if (buffer.includes(0x00)) {
      throw new Error("Invalid TXT file: binary bytes detected.");
    }
    const text = normalizeExtractedText(buffer.toString("utf8"));
    if (!text) {
      throw new Error("The uploaded TXT document contains no readable text.");
    }
    return {
      contentHash,
      totalPages: 1,
      pages: [{ pageNumber: 1, text }],
    };
  }

  if (fileType === "docx") {
    let result;
    try {
      result = await mammoth.extractRawText({ buffer });
    } catch {
      throw new Error(
        "Unable to read DOCX file. The document may be corrupted."
      );
    }
    const text = normalizeExtractedText(result?.value || "");
    if (!text) {
      throw new Error("The uploaded DOCX document contains no readable text.");
    }
    // Split long DOCX documents into logical ~2500-char virtual pages for citation clarity
    const virtualPages = [];
    const pageCharLimit = 2500;
    const paragraphs = text.split(/\n{2,}/);
    let current = "";
    let pageNum = 1;

    for (const para of paragraphs) {
      if (current && current.length + para.length + 2 > pageCharLimit) {
        virtualPages.push({ pageNumber: pageNum, text: current.trim() });
        pageNum += 1;
        current = para;
      } else {
        current = current ? `${current}\n\n${para}` : para;
      }
    }
    if (current.trim()) {
      virtualPages.push({ pageNumber: pageNum, text: current.trim() });
    }

    return {
      contentHash,
      totalPages: virtualPages.length || 1,
      pages: virtualPages.length ? virtualPages : [{ pageNumber: 1, text }],
    };
  }

  if (fileType === "pdf") {
    const parser = new PDFParse({ data: buffer });
    try {
      let parsed;
      try {
        parsed = await parser.getText();
      } catch (err) {
        const msg = String(err?.message || err?.name || "").toLowerCase();
        if (msg.includes("password") || msg.includes("encrypted")) {
          throw new Error(
            "This PDF is password-protected. Please upload an unlocked PDF."
          );
        }
        throw new Error(
          "Unable to parse PDF. The file may be corrupted or unsupported."
        );
      }

      const totalPages = Number(parsed?.total || parsed?.pages?.length || 0);
      if (totalPages === 0) {
        throw new Error("The uploaded PDF contains zero pages.");
      }
      if (totalPages > MAX_PAGES) {
        throw new Error(
          `PDF has ${totalPages} pages, exceeding the maximum allowed limit of ${MAX_PAGES} pages.`
        );
      }

      const rawPages = Array.isArray(parsed?.pages) ? parsed.pages : [];
      const pages = rawPages
        .map((p, idx) => ({
          pageNumber: Number(p?.num || idx + 1),
          text: normalizeExtractedText(p?.text || ""),
        }))
        .filter((p) => p.text.length > 0);

      const totalChars = pages.reduce(
        (sum, p) => sum + p.text.replace(/\s+/g, "").length,
        0
      );

      if (totalChars < 40 || totalChars / totalPages < 10) {
        const ocrErr = new Error(
          "No extractable text was found. This appears to be a scanned PDF and requires OCR before AI indexing."
        );
        ocrErr.ocrRequired = true;
        throw ocrErr;
      }

      return {
        contentHash,
        totalPages,
        pages,
      };
    } finally {
      await parser.destroy().catch(() => {});
    }
  }

  throw new Error(`Unsupported file type: ${fileType}`);
};

/**
 * Split extracted pages into paragraph-aware chunks (~800 tokens, ~120 overlap)
 * while preserving exact pageRange { start, end }.
 */
const chunkExtractedPages = (
  pages,
  { chunkSizeTokens = 800, chunkOverlapTokens = 120 } = {}
) => {
  // Approximate 1 token ~= 4 characters
  const maxChars = Math.max(600, chunkSizeTokens * 4);
  const overlapChars = Math.max(0, Math.min(chunkOverlapTokens * 4, Math.floor(maxChars / 2)));

  // Build flat ordered paragraph units tagged with their source pageNumber
  const units = [];
  for (const page of pages) {
    const paragraphs = page.text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
    for (const para of paragraphs) {
      if (para.length <= maxChars) {
        units.push({ text: para, pageNumber: page.pageNumber });
      } else {
        // Split oversized paragraph along sentence boundaries (or hard wrap if needed)
        const sentences = para.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g) || [para];
        let buf = "";
        for (const sent of sentences) {
          const s = sent.trim();
          if (!s) continue;
          if (s.length > maxChars) {
            if (buf.trim()) {
              units.push({ text: buf.trim(), pageNumber: page.pageNumber });
              buf = "";
            }
            for (let pos = 0; pos < s.length; pos += maxChars - overlapChars) {
              units.push({
                text: s.slice(pos, pos + maxChars).trim(),
                pageNumber: page.pageNumber,
              });
            }
          } else if (buf && buf.length + s.length + 1 > maxChars) {
            units.push({ text: buf.trim(), pageNumber: page.pageNumber });
            buf = s;
          } else {
            buf = buf ? `${buf} ${s}` : s;
          }
        }
        if (buf.trim()) {
          units.push({ text: buf.trim(), pageNumber: page.pageNumber });
        }
      }
    }
  }

  const chunks = [];
  let idx = 0;

  while (idx < units.length) {
    let charCount = 0;
    const selected = [];
    let cursor = idx;

    while (cursor < units.length) {
      const nextUnit = units[cursor];
      const addition = (selected.length > 0 ? 2 : 0) + nextUnit.text.length;
      if (selected.length > 0 && charCount + addition > maxChars) {
        break;
      }
      selected.push(nextUnit);
      charCount += addition;
      cursor += 1;
    }

    const chunkText = selected.map((u) => u.text).join("\n\n").trim();
    if (chunkText) {
      const startPage = selected[0].pageNumber;
      const endPage = selected[selected.length - 1].pageNumber;
      chunks.push({
        chunkIndex: chunks.length,
        chunkText,
        tokenEstimate: Math.max(1, Math.ceil(chunkText.length / 4)),
        pageNumber: startPage,
        pageRange: { start: startPage, end: endPage },
        contentHash: computeSha256(chunkText),
      });
    }

    if (cursor >= units.length || chunks.length >= MAX_CHUNKS_PER_DOC) {
      break;
    }

    // Step backward from cursor to preserve ~overlapChars across chunk boundary
    if (overlapChars > 0) {
      let backChars = 0;
      let nextIdx = cursor;
      while (nextIdx > idx + 1 && backChars < overlapChars) {
        nextIdx -= 1;
        backChars += units[nextIdx].text.length;
      }
      idx = nextIdx > idx ? nextIdx : cursor;
    } else {
      idx = cursor;
    }
  }

  return chunks;
};

/**
 * Execute full extraction -> chunking -> embedding -> MongoDB storage for a LearningDocument.
 */
const processDocumentById = async (documentId, { force = false } = {}) => {
  const doc = await LearningDocument.findById(documentId);
  if (!doc) return null;

  try {
    await LearningDocument.updateOne(
      { _id: doc._id },
      {
        $set: {
          processingStatus: "Processing",
          processingError: "",
          ocrRequired: false,
        },
        $inc: { processingAttempts: 1 },
      }
    );

    const settings = await getLearningSettings(doc.institutionCode);
    const chunkSizeTokens = Number(settings.chunkSizeTokens || 800);
    const chunkOverlapTokens = Number(settings.chunkOverlapTokens || 120);
    const chunkingConfigHash = computeSha256(
      `${chunkSizeTokens}:${chunkOverlapTokens}:${EMBEDDING_MODEL}:${EMBEDDING_DIMENSIONS}:${EMBEDDING_VERSION}`
    );

    const filePath = resolveDocumentBufferPath(doc);
    const extracted = await extractPagesFromFile(filePath, doc.fileType);

    // Skip duplicate re-embedding if content hash, chunking config, and existing chunks match
    if (
      !force &&
      doc.contentHash === extracted.contentHash &&
      doc.chunkingConfigHash === chunkingConfigHash &&
      doc.totalChunks > 0
    ) {
      const existingChunkCount = await DocumentChunk.countDocuments({
        documentId: doc._id,
      });
      if (existingChunkCount === doc.totalChunks) {
        await LearningDocument.updateOne(
          { _id: doc._id },
          {
            $set: {
              processingStatus: "Ready",
              totalPages: extracted.totalPages,
              processedAt: new Date(),
            },
          }
        );
        return { skipped: true, totalChunks: existingChunkCount };
      }
    }

    const rawChunks = chunkExtractedPages(extracted.pages, {
      chunkSizeTokens,
      chunkOverlapTokens,
    });

    if (rawChunks.length === 0) {
      throw new Error("No meaningful text chunks could be created from this document.");
    }

    const embeddings = await embedDocumentChunks(
      rawChunks.map((c) => c.chunkText),
      {
        userId: doc.uploadedBy,
        userRole: doc.userRole,
        institutionCode: doc.institutionCode,
        subjectId: doc.subject,
      }
    );

    const chunkDocs = rawChunks.map((chunk, i) => ({
      documentId: doc._id,
      chunkIndex: chunk.chunkIndex,
      chunkText: chunk.chunkText,
      tokenEstimate: chunk.tokenEstimate,
      pageNumber: chunk.pageNumber,
      pageRange: chunk.pageRange,
      subjectId: doc.subject || null,
      subjectName: doc.subjectName || "",
      institutionCode: doc.institutionCode,
      ownerId: doc.uploadedBy,
      visibility: doc.visibility,
      accessScope: doc.accessScope,
      sourceStudyMaterialId: doc.sourceStudyMaterial || null,
      status: "Ready",
      contentHash: chunk.contentHash,
      embedding: embeddings[i],
      embeddingModel: EMBEDDING_MODEL,
      embeddingDimensions: EMBEDDING_DIMENSIONS,
      embeddingVersion: EMBEDDING_VERSION,
    }));

    // Replace existing chunks cleanly to prevent duplicates on reprocess
    await DocumentChunk.deleteMany({ documentId: doc._id });
    await DocumentChunk.insertMany(chunkDocs, { ordered: true });

    await LearningDocument.updateOne(
      { _id: doc._id },
      {
        $set: {
          contentHash: extracted.contentHash,
          chunkingConfigHash,
          embeddingModel: EMBEDDING_MODEL,
          embeddingDimensions: EMBEDDING_DIMENSIONS,
          embeddingVersion: EMBEDDING_VERSION,
          totalPages: extracted.totalPages,
          totalChunks: chunkDocs.length,
          processingStatus: "Ready",
          processingError: "",
          ocrRequired: false,
          processedAt: new Date(),
        },
      }
    );

    return {
      skipped: false,
      totalPages: extracted.totalPages,
      totalChunks: chunkDocs.length,
    };
  } catch (error) {
    await LearningDocument.updateOne(
      { _id: doc._id },
      {
        $set: {
          processingStatus: "Failed",
          processingError: String(error?.message || "Document processing failed.").slice(
            0,
            500
          ),
          ocrRequired: Boolean(error?.ocrRequired),
        },
      }
    ).catch(() => {});
    return null;
  }
};

const runQueuePump = () => {
  while (activeWorkers < CONCURRENCY_LIMIT && pendingQueue.length > 0) {
    const job = pendingQueue.shift();
    if (!job) break;
    activeWorkers += 1;

    setImmediate(async () => {
      try {
        await processDocumentById(job.documentId, { force: job.force });
      } finally {
        queuedDocIds.delete(String(job.documentId));
        activeWorkers -= 1;
        runQueuePump();
      }
    });
  }
};

const enqueueDocumentProcessing = (documentId, { force = false } = {}) => {
  const key = String(documentId);
  if (queuedDocIds.has(key)) return false;
  queuedDocIds.add(key);
  pendingQueue.push({ documentId: key, force });
  runQueuePump();
  return true;
};

/**
 * Recover any documents left in Pending or Processing state after a server restart.
 */
const recoverPendingDocuments = async () => {
  const stuckDocs = await LearningDocument.find({
    processingStatus: { $in: ["Pending", "Processing"] },
  })
    .select("_id")
    .sort({ createdAt: 1 })
    .limit(50)
    .lean();

  for (const doc of stuckDocs) {
    enqueueDocumentProcessing(doc._id, { force: false });
  }

  return stuckDocs.length;
};

module.exports = {
  computeSha256,
  extractPagesFromFile,
  chunkExtractedPages,
  processDocumentById,
  enqueueDocumentProcessing,
  recoverPendingDocuments,
};
