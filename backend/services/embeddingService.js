
const crypto = require("crypto");
const { GoogleGenAI } = require("@google/genai");
const { trackLearningUsage } = require("../models/LearningUsage");

let genAIClient = null;

const getClient = () => {
  const apiKey = String(process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }
  if (!genAIClient) {
    genAIClient = new GoogleGenAI({ apiKey });
  }
  return genAIClient;
};

const EMBEDDING_MODEL =
  String(process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001").trim();
const EMBEDDING_DIMENSIONS = Number(process.env.GEMINI_EMBEDDING_DIMENSIONS || 768);
const EMBEDDING_VERSION = "v1";
const BATCH_SIZE = Math.min(Math.max(Number(process.env.EMBEDDING_BATCH_SIZE || 20), 1), 50);
const MIN_BATCH_INTERVAL_MS = Number(process.env.EMBEDDING_RATE_DELAY_MS || 250);
const MAX_CACHE_ENTRIES = 1000;
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

// Simple bounded in-memory LRU/TTL cache
const embeddingCache = new Map();
let lastCallTimestamp = 0;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const normalizeL2 = (vector) => {
  if (!Array.isArray(vector) || vector.length === 0) return vector;
  let sumSq = 0;
  for (let i = 0; i < vector.length; i += 1) {
    sumSq += vector[i] * vector[i];
  }
  const norm = Math.sqrt(sumSq);
  if (!norm || norm === 0) return vector;
  return vector.map((v) => Number((v / norm).toFixed(8)));
};

const getCacheKey = (text, taskType) =>
  crypto
    .createHash("sha256")
    .update(`${EMBEDDING_MODEL}:${EMBEDDING_DIMENSIONS}:${taskType}:${text}`)
    .digest("hex");

const getFromCache = (key) => {
  const entry = embeddingCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    embeddingCache.delete(key);
    return null;
  }
  // Refresh insertion order for LRU
  embeddingCache.delete(key);
  embeddingCache.set(key, entry);
  return entry.vector;
};

const setInCache = (key, vector) => {
  if (embeddingCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = embeddingCache.keys().next().value;
    if (oldestKey) embeddingCache.delete(oldestKey);
  }
  embeddingCache.set(key, {
    vector,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
};

const paceRequests = async () => {
  const elapsed = Date.now() - lastCallTimestamp;
  if (elapsed < MIN_BATCH_INTERVAL_MS) {
    await sleep(MIN_BATCH_INTERVAL_MS - elapsed);
  }
  lastCallTimestamp = Date.now();
};

const isRetryableError = (err) => {
  const msg = String(err?.message || "").toLowerCase();
  const status = Number(err?.status || err?.code || 0);
  return (
    status === 429 ||
    status === 500 ||
    status === 503 ||
    msg.includes("429") ||
    msg.includes("rate limit") ||
    msg.includes("quota") ||
    msg.includes("temporarily unavailable") ||
    msg.includes("timed out") ||
    msg.includes("econnreset")
  );
};

const withTimeout = (promise, ms = 25000) =>
  Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error("Gemini embedding request timed out")), ms)
    ),
  ]);

const executeBatchWithRetry = async (texts, taskType, maxRetries = 4) => {
  const client = getClient();

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      await paceRequests();

      // Use explicit Content objects ({ parts: [{ text }] }) so batching always yields 1 vector per text
      const contents = texts.map((text) => ({ parts: [{ text }] }));

      const response = await withTimeout(
        client.models.embedContent({
          model: EMBEDDING_MODEL,
          contents,
          config: {
            outputDimensionality: EMBEDDING_DIMENSIONS,
            taskType,
          },
        })
      );

      const vectors = (response?.embeddings || []).map((item) => item?.values || []);
      if (vectors.length !== texts.length) {
        throw new Error(
          `Embedding count mismatch: expected ${texts.length}, got ${vectors.length}.`
        );
      }

      // Google recommends L2-normalizing gemini-embedding-001 when dimensions < 3072
      return vectors.map((vec) =>
        EMBEDDING_DIMENSIONS < 3072 ? normalizeL2(vec) : vec
      );
    } catch (error) {
      if (attempt < maxRetries && isRetryableError(error)) {
        const backoffMs = Math.min(1000 * 2 ** attempt + Math.random() * 400, 15000);
        await sleep(backoffMs);
        continue;
      }
      throw error;
    }
  }
  throw new Error("Failed to generate embeddings after retries.");
};

/**
 * Generate embeddings for multiple document chunks with caching, batching, and usage tracking.
 */
const embedDocumentChunks = async (texts, usageMeta = null) => {
  if (!Array.isArray(texts) || texts.length === 0) return [];

  const results = new Array(texts.length);
  const uncachedIndices = [];
  const uncachedTexts = [];

  for (let i = 0; i < texts.length; i += 1) {
    const cleanText = String(texts[i] || "").trim();
    const key = getCacheKey(cleanText, "RETRIEVAL_DOCUMENT");
    const cached = getFromCache(key);
    if (cached) {
      results[i] = cached;
    } else {
      uncachedIndices.push({ index: i, key });
      uncachedTexts.push(cleanText);
    }
  }

  let apiCalls = 0;
  for (let offset = 0; offset < uncachedTexts.length; offset += BATCH_SIZE) {
    const batchTexts = uncachedTexts.slice(offset, offset + BATCH_SIZE);
    const batchMeta = uncachedIndices.slice(offset, offset + BATCH_SIZE);

    const vectors = await executeBatchWithRetry(batchTexts, "RETRIEVAL_DOCUMENT");
    apiCalls += 1;

    for (let j = 0; j < vectors.length; j += 1) {
      const { index, key } = batchMeta[j];
      results[index] = vectors[j];
      setInCache(key, vectors[j]);
    }
  }

  if (usageMeta?.userId && apiCalls > 0) {
    const charTotal = uncachedTexts.reduce((s, t) => s + t.length, 0);
    await trackLearningUsage({
      userId: usageMeta.userId,
      userRole: usageMeta.userRole,
      institutionCode: usageMeta.institutionCode,
      subjectId: usageMeta.subjectId || null,
      embeddingCalls: apiCalls,
      embeddedChunks: uncachedTexts.length,
      estimatedTokens: Math.ceil(charTotal / 4),
    });
  }

  return results;
};

/**
 * Generate a single query embedding using RETRIEVAL_QUERY taskType.
 */
const embedQuery = async (queryText, usageMeta = null) => {
  const cleanQuery = String(queryText || "").trim();
  if (!cleanQuery) {
    throw new Error("Cannot generate embedding for empty query.");
  }

  const key = getCacheKey(cleanQuery, "RETRIEVAL_QUERY");
  const cached = getFromCache(key);
  if (cached) return cached;

  const [vector] = await executeBatchWithRetry([cleanQuery], "RETRIEVAL_QUERY");
  setInCache(key, vector);

  if (usageMeta?.userId) {
    await trackLearningUsage({
      userId: usageMeta.userId,
      userRole: usageMeta.userRole,
      institutionCode: usageMeta.institutionCode,
      subjectId: usageMeta.subjectId || null,
      embeddingCalls: 1,
      estimatedTokens: Math.ceil(cleanQuery.length / 4),
    });
  }

  return vector;
};

module.exports = {
  EMBEDDING_MODEL,
  EMBEDDING_DIMENSIONS,
  EMBEDDING_VERSION,
  embedDocumentChunks,
  embedQuery,
};