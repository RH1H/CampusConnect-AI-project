const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const multer = require("multer");

const PRIVATE_ASSIGNMENT_UPLOAD_DIR = path.resolve(
  __dirname,
  "../private_uploads/assignment-submissions"
);
const LEGACY_PUBLIC_UPLOAD_DIR = path.resolve(__dirname, "../uploads");

const ensureUploadDir = () => {
  if (!fs.existsSync(PRIVATE_ASSIGNMENT_UPLOAD_DIR)) {
    fs.mkdirSync(PRIVATE_ASSIGNMENT_UPLOAD_DIR, { recursive: true });
  }
};

ensureUploadDir();

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_FILE_RULES = {
  ".pdf": { mimes: ["application/pdf"], kind: "pdf" },
  ".doc": { mimes: ["application/msword"], kind: "ole2" },
  ".docx": {
    mimes: [
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ],
    kind: "zip",
  },
  ".txt": { mimes: ["text/plain"], kind: "text" },
  ".jpg": { mimes: ["image/jpeg", "image/pjpeg"], kind: "jpeg" },
  ".jpeg": { mimes: ["image/jpeg", "image/pjpeg"], kind: "jpeg" },
  ".png": { mimes: ["image/png"], kind: "png" },
};

const PREVIEWABLE_MIME_TYPES = new Set([
  "application/pdf",
  "text/plain",
  "image/jpeg",
  "image/pjpeg",
  "image/png",
]);

const sanitizeOriginalFileName = (name) =>
  path
    .basename(String(name || "submission"))
    .replace(/[\x00-\x1f\x7f<>:"/\\|?*]/g, "_")
    .trim()
    .slice(0, 180);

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

const resolvePrivateSubmissionPath = (fileKey) => {
  if (!fileKey || typeof fileKey !== "string") {
    throw new Error("Invalid attachment file key.");
  }
  const baseName = path.basename(fileKey.trim());
  if (!baseName || baseName !== fileKey.trim() || hasUnsafeFileChars(baseName)) {
    throw new Error("Unsafe attachment reference rejected.");
  }
  const resolved = path.resolve(PRIVATE_ASSIGNMENT_UPLOAD_DIR, baseName);
  if (!resolved.startsWith(`${PRIVATE_ASSIGNMENT_UPLOAD_DIR}${path.sep}`)) {
    throw new Error("Path traversal rejected.");
  }
  return resolved;
};

const resolveLegacyUploadPath = (legacyUrl) => {
  const raw = String(legacyUrl || "").trim();
  if (!raw.startsWith("/uploads/")) {
    throw new Error("Invalid legacy upload reference.");
  }
  const baseName = path.basename(raw.slice("/uploads/".length));
  if (!baseName || hasUnsafeFileChars(baseName)) {
    throw new Error("Unsafe legacy attachment reference.");
  }
  const resolved = path.resolve(LEGACY_PUBLIC_UPLOAD_DIR, baseName);
  if (!resolved.startsWith(`${LEGACY_PUBLIC_UPLOAD_DIR}${path.sep}`)) {
    throw new Error("Path traversal rejected.");
  }
  return resolved;
};

const safeDeleteAssignmentFile = async (fileKey) => {
  if (!fileKey) return false;
  try {
    const filePath = resolvePrivateSubmissionPath(fileKey);
    await fs.promises.unlink(filePath);
    return true;
  } catch (err) {
    if (err.code !== "ENOENT") {
      console.error("Assignment file cleanup warning:", err.message);
    }
    return false;
  }
};

const validateUploadedContent = async (file) => {
  if (!file?.path) throw new Error("Uploaded file is missing.");
  const ext = path.extname(file.originalname || "").toLowerCase();
  const rule = ALLOWED_FILE_RULES[ext];
  if (!rule) throw new Error("Unsupported assignment file type.");

  let handle;
  try {
    handle = await fs.promises.open(file.path, "r");
    const stats = await handle.stat();
    if (!stats.isFile() || stats.size <= 0) {
      throw new Error("Uploaded file is empty.");
    }

    const headerLen = Math.min(stats.size, 32);
    const header = Buffer.alloc(headerLen);
    await handle.read(header, 0, headerLen, 0);

    if (rule.kind === "pdf") {
      const idx = header.indexOf(Buffer.from("%PDF-"));
      if (idx === -1 || idx > 16) {
        throw new Error("Invalid PDF file signature.");
      }
    } else if (rule.kind === "jpeg") {
      if (
        headerLen < 3 ||
        header[0] !== 0xff ||
        header[1] !== 0xd8 ||
        header[2] !== 0xff
      ) {
        throw new Error("Invalid JPEG file signature.");
      }
    } else if (rule.kind === "png") {
      const pngSig = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      ]);
      if (headerLen < 8 || !header.subarray(0, 8).equals(pngSig)) {
        throw new Error("Invalid PNG file signature.");
      }
    } else if (rule.kind === "ole2") {
      const ole2Sig = Buffer.from([
        0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1,
      ]);
      if (
        stats.size < 512 ||
        headerLen < 8 ||
        !header.subarray(0, 8).equals(ole2Sig)
      ) {
        throw new Error("Invalid DOC file signature.");
      }
    } else if (rule.kind === "zip") {
      if (
        headerLen < 4 ||
        header[0] !== 0x50 ||
        header[1] !== 0x4b ||
        header[2] !== 0x03 ||
        header[3] !== 0x04
      ) {
        throw new Error("Invalid DOCX archive signature.");
      }
    }
  } finally {
    if (handle) {
      await handle.close();
    }
  }
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    ensureUploadDir();
    cb(null, PRIVATE_ASSIGNMENT_UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const safeExt = ALLOWED_FILE_RULES[ext] ? ext : "";
    cb(null, `${Date.now()}-${crypto.randomUUID()}${safeExt}`);
  },
});

const fileFilter = (req, file, cb) => {
  const originalName = String(file.originalname || "");
  if (hasUnsafeFileChars(path.basename(originalName))) {
    return cb(new Error("Invalid file name."));
  }
  const ext = path.extname(originalName).toLowerCase();
  const rule = ALLOWED_FILE_RULES[ext];
  if (!rule) {
    return cb(
      new Error(
        "Invalid file type. Allowed: PDF, DOC, DOCX, TXT, JPG, JPEG, PNG."
      )
    );
  }
  const mime = String(file.mimetype || "").toLowerCase().trim();
  if (!rule.mimes.includes(mime)) {
    return cb(
      new Error(`File MIME type (${mime || "unknown"}) does not match ${ext}.`)
    );
  }
  return cb(null, true);
};

const assignmentMulter = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
});

const assignmentUploadMiddleware = (req, res, next) => {
  const single = assignmentMulter.single("file");
  single(req, res, async (err) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({
          success: false,
          message: "File size must be less than 10 MB.",
        });
      }
      return res.status(400).json({
        success: false,
        message: err.message || "File upload failed.",
      });
    }

    if (!req.file) {
      return next();
    }

    try {
      await validateUploadedContent(req.file);
      req.file.sanitizedOriginalName = sanitizeOriginalFileName(
        req.file.originalname
      );
      return next();
    } catch (validationError) {
      await safeDeleteAssignmentFile(req.file.filename);
      return res.status(400).json({
        success: false,
        message:
          validationError.message || "Uploaded file failed security validation.",
      });
    }
  });
};

const isPreviewableMimeType = (mimeType) =>
  PREVIEWABLE_MIME_TYPES.has(String(mimeType || "").toLowerCase().trim());

module.exports = {
  PRIVATE_ASSIGNMENT_UPLOAD_DIR,
  assignmentUploadMiddleware,
  resolvePrivateSubmissionPath,
  resolveLegacyUploadPath,
  safeDeleteAssignmentFile,
  sanitizeOriginalFileName,
  isPreviewableMimeType,
};