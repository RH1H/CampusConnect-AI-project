
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const multer = require("multer");
const { getLearningSettings } = require("../models/LearningSettings");

const LEARNING_UPLOAD_DIR = path.resolve(
  __dirname,
  "../private_uploads/learning-documents"
);

const ensureLearningUploadDir = () => {
  if (!fs.existsSync(LEARNING_UPLOAD_DIR)) {
    fs.mkdirSync(LEARNING_UPLOAD_DIR, { recursive: true });
  }
};

ensureLearningUploadDir();

const ALLOWED_LEARNING_FILES = {
  ".pdf": {
    fileType: "pdf",
    mimes: ["application/pdf"],
    kind: "pdf",
  },
  ".docx": {
    fileType: "docx",
    mimes: [
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ],
    kind: "docx",
  },
  ".txt": {
    fileType: "txt",
    mimes: ["text/plain"],
    kind: "txt",
  },
};

const sanitizeOriginalFilename = (name) =>
  path
    .basename(String(name || "document"))
    .replace(/[\x00-\x1f\x7f<>:"/\\|?*]/g, "_")
    .trim()
    .slice(0, 200);

const hasUnsafeFileChars = (name) => {
  const raw = String(name || "");
  return (
    !raw ||
    raw.includes("\0") ||
    raw.includes("..") ||
    raw.includes("/") ||
    raw.includes("\\")
  );
};

const resolveLearningFilePath = (fileKey) => {
  if (!fileKey || typeof fileKey !== "string") {
    throw new Error("Invalid learning document key.");
  }
  const baseName = path.basename(fileKey.trim());
  if (!baseName || baseName !== fileKey.trim() || hasUnsafeFileChars(baseName)) {
    throw new Error("Unsafe learning document key rejected.");
  }
  const resolved = path.resolve(LEARNING_UPLOAD_DIR, baseName);
  if (!resolved.startsWith(`${LEARNING_UPLOAD_DIR}${path.sep}`)) {
    throw new Error("Path traversal attempt rejected.");
  }
  return resolved;
};

const safeDeleteLearningFile = async (fileKey) => {
  if (!fileKey) return false;
  try {
    const filePath = resolveLearningFilePath(fileKey);
    await fs.promises.unlink(filePath);
    return true;
  } catch (err) {
    if (err.code !== "ENOENT") {
      console.error("Learning document cleanup warning:", err.message);
    }
    return false;
  }
};

const readZipEntryNames = async (handle, fileSize) => {
  const tailReadSize = Math.min(fileSize, 65536);
  const tailBuffer = Buffer.alloc(tailReadSize);
  await handle.read(tailBuffer, 0, tailReadSize, fileSize - tailReadSize);

  let eocdOffset = -1;
  for (let i = tailReadSize - 22; i >= 0; i -= 1) {
    if (tailBuffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) return null;

  const cdSize = tailBuffer.readUInt32LE(eocdOffset + 12);
  const cdOffset = tailBuffer.readUInt32LE(eocdOffset + 16);
  if (cdSize === 0 || cdOffset + cdSize > fileSize || cdSize > 4 * 1024 * 1024) {
    return null;
  }

  const cdBuffer = Buffer.alloc(cdSize);
  await handle.read(cdBuffer, 0, cdSize, cdOffset);

  const entries = [];
  let cursor = 0;
  while (cursor + 46 <= cdBuffer.length) {
    if (cdBuffer.readUInt32LE(cursor) !== 0x02014b50) break;
    const nameLen = cdBuffer.readUInt16LE(cursor + 28);
    const extraLen = cdBuffer.readUInt16LE(cursor + 30);
    const commentLen = cdBuffer.readUInt16LE(cursor + 32);
    const nameStart = cursor + 46;
    const nameEnd = nameStart + nameLen;
    if (nameEnd > cdBuffer.length) break;
    entries.push(cdBuffer.toString("utf8", nameStart, nameEnd));
    cursor = nameEnd + extraLen + commentLen;
  }
  return entries;
};

const validateLearningFileContent = async (file) => {
  if (!file?.path) throw new Error("Uploaded file is missing.");

  const ext = path.extname(file.originalname || "").toLowerCase();
  const rule = ALLOWED_LEARNING_FILES[ext];
  if (!rule) throw new Error("Unsupported document format.");

  let handle;
  try {
    handle = await fs.promises.open(file.path, "r");
    const stats = await handle.stat();
    if (!stats.isFile() || stats.size <= 0) {
      throw new Error("Uploaded document is empty.");
    }

    const headerLen = Math.min(stats.size, 512);
    const header = Buffer.alloc(headerLen);
    await handle.read(header, 0, headerLen, 0);

    if (rule.kind === "pdf") {
      const idx = header.indexOf(Buffer.from("%PDF-"));
      if (idx === -1 || idx > 16) {
        throw new Error("Invalid PDF file signature.");
      }
      return rule;
    }

    if (rule.kind === "docx") {
      if (
        headerLen < 4 ||
        header[0] !== 0x50 ||
        header[1] !== 0x4b ||
        header[2] !== 0x03 ||
        header[3] !== 0x04
      ) {
        throw new Error("Invalid DOCX archive signature.");
      }
      const entries = await readZipEntryNames(handle, stats.size);
      if (
        !entries ||
        !entries.some((n) => n.toLowerCase() === "[content_types].xml") ||
        !entries.some((n) => n.toLowerCase().startsWith("word/"))
      ) {
        throw new Error("File content does not match a valid DOCX document.");
      }
      return rule;
    }

    if (rule.kind === "txt") {
      if (header.includes(0x00)) {
        throw new Error("Invalid TXT document: binary content detected.");
      }
      return rule;
    }

    return rule;
  } finally {
    if (handle) await handle.close();
  }
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    ensureLearningUploadDir();
    cb(null, LEARNING_UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const safeExt = ALLOWED_LEARNING_FILES[ext] ? ext : "";
    cb(null, `${Date.now()}-${crypto.randomUUID()}${safeExt}`);
  },
});

const fileFilter = (req, file, cb) => {
  const originalName = String(file.originalname || "");
  if (hasUnsafeFileChars(path.basename(originalName))) {
    return cb(new Error("Invalid file name."));
  }
  const ext = path.extname(originalName).toLowerCase();
  const rule = ALLOWED_LEARNING_FILES[ext];
  if (!rule) {
    return cb(new Error("Unsupported file format. Allowed: PDF, DOCX, TXT."));
  }
  const mime = String(file.mimetype || "").toLowerCase().trim();
  if (!rule.mimes.includes(mime)) {
    return cb(
      new Error(`File MIME type (${mime || "unknown"}) does not match ${ext.toUpperCase()}.`)
    );
  }
  return cb(null, true);
};

const learningUploadMiddleware = async (req, res, next) => {
  try {
    const instCode = req.learningUser?.institutionCode || "GLOBAL";
    const settings = await getLearningSettings(instCode);
    const maxSizeMb = Number(settings.maxUploadSizeMb) || 20;
    const maxSizeBytes = Math.floor(maxSizeMb * 1024 * 1024);

    const uploader = multer({
      storage,
      fileFilter,
      limits: { fileSize: maxSizeBytes, files: 1 },
    }).single("file");

    uploader(req, res, async (err) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
          return res.status(400).json({
            success: false,
            message: `Document size must not exceed ${maxSizeMb} MB.`,
          });
        }
        return res.status(400).json({
          success: false,
          message: err.message || "Document upload failed.",
        });
      }

      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: "Please attach a PDF, DOCX, or TXT document to upload.",
        });
      }

      try {
        const rule = await validateLearningFileContent(req.file);
        req.file.sanitizedOriginalName = sanitizeOriginalFilename(req.file.originalname);
        req.file.learningFileType = rule.fileType;
        return next();
      } catch (validationError) {
        await safeDeleteLearningFile(req.file.filename);
        return res.status(400).json({
          success: false,
          message:
            validationError.message || "Uploaded document failed security validation.",
        });
      }
    });
  } catch (error) {
    console.error("Learning upload middleware error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to initialize document upload.",
    });
  }
};

module.exports = {
  LEARNING_UPLOAD_DIR,
  ALLOWED_LEARNING_FILES,
  learningUploadMiddleware,
  resolveLearningFilePath,
  safeDeleteLearningFile,
  sanitizeOriginalFilename,
};