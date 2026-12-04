const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const multer = require("multer");

// Private directory outside backend/uploads (never exposed via express.static)
const PRIVATE_UPLOAD_ROOT = path.resolve(__dirname, "../private_uploads");
const STUDY_MATERIAL_UPLOAD_DIR = path.resolve(
  PRIVATE_UPLOAD_ROOT,
  "study-materials"
);

const ensurePrivateUploadDir = () => {
  if (!fs.existsSync(STUDY_MATERIAL_UPLOAD_DIR)) {
    fs.mkdirSync(STUDY_MATERIAL_UPLOAD_DIR, { recursive: true });
  }
};

ensurePrivateUploadDir();

const resolveMaxFileSizeMb = () => {
  const configured = Number(process.env.STUDY_MATERIAL_MAX_FILE_SIZE_MB);
  return Number.isFinite(configured) && configured > 0 ? configured : 20;
};

const MAX_FILE_SIZE_MB = resolveMaxFileSizeMb();
const MAX_FILE_SIZE_BYTES = Math.floor(MAX_FILE_SIZE_MB * 1024 * 1024);

// Strict extension -> allowed MIME types mapping
const ALLOWED_FILE_RULES = {
  ".pdf": {
    mimes: ["application/pdf"],
    previewable: true,
    kind: "pdf",
  },
  ".ppt": {
    mimes: [
      "application/vnd.ms-powerpoint",
      "application/mspowerpoint",
      "application/powerpoint",
      "application/x-mspowerpoint",
    ],
    previewable: false,
    kind: "ole2",
  },
  ".pptx": {
    mimes: [
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ],
    previewable: false,
    kind: "pptx",
  },
  ".doc": {
    mimes: ["application/msword"],
    previewable: false,
    kind: "ole2",
  },
  ".docx": {
    mimes: [
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ],
    previewable: false,
    kind: "docx",
  },
  ".jpg": {
    mimes: ["image/jpeg", "image/pjpeg"],
    previewable: true,
    kind: "jpeg",
  },
  ".jpeg": {
    mimes: ["image/jpeg", "image/pjpeg"],
    previewable: true,
    kind: "jpeg",
  },
  ".png": {
    mimes: ["image/png"],
    previewable: true,
    kind: "png",
  },
};

const PREVIEWABLE_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/pjpeg",
  "image/png",
]);

const sanitizeOriginalFileName = (originalName) => {
  const base = path.basename(String(originalName || "file"));
  return base.replace(/[\x00-\x1f\x7f<>:"/\\|?*]/g, "_").trim().slice(0, 200);
};

const hasUnsafeFileNameCharacters = (name) => {
  const raw = String(name || "");
  return (
    !raw ||
    raw.includes("\0") ||
    raw.includes("..") ||
    raw.includes("/") ||
    raw.includes("\\")
  );
};

/**
 * Resolve a stored private file reference safely inside STUDY_MATERIAL_UPLOAD_DIR.
 * Throws if path traversal or invalid file key is detected.
 */
const resolvePrivateFilePath = (storedFileRef) => {
  if (!storedFileRef || typeof storedFileRef !== "string") {
    throw new Error("Invalid file reference.");
  }

  const fileName = path.basename(storedFileRef.trim());
  if (
    !fileName ||
    fileName !== storedFileRef.trim() ||
    hasUnsafeFileNameCharacters(fileName)
  ) {
    throw new Error("Unsafe file reference rejected.");
  }

  const resolvedPath = path.resolve(STUDY_MATERIAL_UPLOAD_DIR, fileName);
  const expectedPrefix = `${STUDY_MATERIAL_UPLOAD_DIR}${path.sep}`;

  if (!resolvedPath.startsWith(expectedPrefix)) {
    throw new Error("Path traversal attempt rejected.");
  }

  return resolvedPath;
};

/**
 * Safely delete a file inside STUDY_MATERIAL_UPLOAD_DIR.
 * Never throws if the file is already absent.
 */
const safeDeleteFile = async (storedFileRefOrPath) => {
  if (!storedFileRefOrPath || typeof storedFileRefOrPath !== "string") {
    return false;
  }

  try {
    const fileName = path.basename(storedFileRefOrPath.trim());
    const targetPath = resolvePrivateFilePath(fileName);
    await fs.promises.unlink(targetPath);
    return true;
  } catch (error) {
    if (error.code !== "ENOENT") {
      console.error("Private file cleanup warning:", error.message);
    }
    return false;
  }
};

/**
 * Read OOXML ZIP Central Directory entry names in pure Node (no extra dependencies)
 * to confirm valid PPTX (ppt/) or DOCX (word/) structure and [Content_Types].xml.
 */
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

  if (eocdOffset === -1) {
    return null;
  }

  const cdSize = tailBuffer.readUInt32LE(eocdOffset + 12);
  const cdOffset = tailBuffer.readUInt32LE(eocdOffset + 16);

  if (
    cdSize === 0 ||
    cdOffset + cdSize > fileSize ||
    cdSize > 4 * 1024 * 1024
  ) {
    return null;
  }

  const cdBuffer = Buffer.alloc(cdSize);
  await handle.read(cdBuffer, 0, cdSize, cdOffset);

  const entries = [];
  let cursor = 0;

  while (cursor + 46 <= cdBuffer.length) {
    if (cdBuffer.readUInt32LE(cursor) !== 0x02014b50) {
      break;
    }

    const nameLen = cdBuffer.readUInt16LE(cursor + 28);
    const extraLen = cdBuffer.readUInt16LE(cursor + 30);
    const commentLen = cdBuffer.readUInt16LE(cursor + 32);

    const nameStart = cursor + 46;
    const nameEnd = nameStart + nameLen;
    if (nameEnd > cdBuffer.length) {
      break;
    }

    entries.push(cdBuffer.toString("utf8", nameStart, nameEnd));
    cursor = nameEnd + extraLen + commentLen;
  }

  return entries;
};

/**
 * Validate actual binary/archive file content against the declared extension.
 */
const validateUploadedFileContent = async (file) => {
  if (!file || !file.path) {
    throw new Error("Uploaded file is missing.");
  }

  const ext = path.extname(file.originalname || "").toLowerCase();
  const rule = ALLOWED_FILE_RULES[ext];

  if (!rule) {
    throw new Error("Unsupported study material file extension.");
  }

  let handle;
  try {
    handle = await fs.promises.open(file.path, "r");
    const stats = await handle.stat();

    if (!stats.isFile() || stats.size <= 0) {
      throw new Error("Uploaded file is empty or invalid.");
    }

    const headerLen = Math.min(stats.size, 32);
    const header = Buffer.alloc(headerLen);
    await handle.read(header, 0, headerLen, 0);

    if (rule.kind === "pdf") {
      const pdfIndex = header.indexOf(Buffer.from("%PDF-"));
      if (pdfIndex === -1 || pdfIndex > 16) {
        throw new Error("Invalid PDF file signature.");
      }
      return;
    }

    if (rule.kind === "jpeg") {
      if (
        headerLen < 3 ||
        header[0] !== 0xff ||
        header[1] !== 0xd8 ||
        header[2] !== 0xff
      ) {
        throw new Error("Invalid JPEG image file signature.");
      }
      return;
    }

    if (rule.kind === "png") {
      const pngSig = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      ]);
      if (headerLen < 8 || !header.subarray(0, 8).equals(pngSig)) {
        throw new Error("Invalid PNG image file signature.");
      }
      return;
    }

    if (rule.kind === "ole2") {
      // Legacy Office (.doc, .ppt) OLE2 Compound Document signature
      const ole2Sig = Buffer.from([
        0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1,
      ]);
      if (
        stats.size < 512 ||
        headerLen < 8 ||
        !header.subarray(0, 8).equals(ole2Sig)
      ) {
        throw new Error(
          `Invalid ${ext.toUpperCase()} Office document signature.`
        );
      }
      return;
    }

    if (rule.kind === "docx" || rule.kind === "pptx") {
      // OOXML documents are ZIP archives starting with PK\x03\x04
      if (
        headerLen < 4 ||
        header[0] !== 0x50 ||
        header[1] !== 0x4b ||
        header[2] !== 0x03 ||
        header[3] !== 0x04
      ) {
        throw new Error(
          `Invalid ${ext.toUpperCase()} Office archive signature.`
        );
      }

      const entries = await readZipEntryNames(handle, stats.size);
      if (!entries || entries.length === 0) {
        throw new Error(
          `Corrupt or invalid ${ext.toUpperCase()} archive structure.`
        );
      }

      const hasContentTypes = entries.some(
        (name) => name.toLowerCase() === "[content_types].xml"
      );
      const expectedPrefix = rule.kind === "docx" ? "word/" : "ppt/";
      const hasOfficeDir = entries.some((name) =>
        name.toLowerCase().startsWith(expectedPrefix)
      );

      if (!hasContentTypes || !hasOfficeDir) {
        throw new Error(
          `File content does not match a valid ${ext.toUpperCase()} document.`
        );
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
    ensurePrivateUploadDir();
    cb(null, STUDY_MATERIAL_UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const safeExt = ALLOWED_FILE_RULES[ext] ? ext : "";
    const uniqueName = `${Date.now()}-${crypto.randomUUID()}${safeExt}`;
    cb(null, uniqueName);
  },
});

const fileFilter = (req, file, cb) => {
  const originalName = String(file.originalname || "");
  if (hasUnsafeFileNameCharacters(path.basename(originalName))) {
    return cb(new Error("Invalid file name."));
  }

  const ext = path.extname(originalName).toLowerCase();
  const rule = ALLOWED_FILE_RULES[ext];

  if (!rule) {
    return cb(
      new Error(
        "Unsupported file format. Allowed: PDF, PPT, PPTX, DOC, DOCX, JPG, JPEG, PNG."
      )
    );
  }

  const mime = String(file.mimetype || "").toLowerCase().trim();
  if (!rule.mimes.includes(mime)) {
    return cb(
      new Error(
        `File MIME type (${mime || "unknown"}) does not match ${ext.toUpperCase()} format.`
      )
    );
  }

  return cb(null, true);
};

const studyMaterialMulter = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
});

/**
 * Express middleware that executes Multer upload, catches upload errors locally
 * (preventing conflicts with server.js's 2MB profile picture error message),
 * and validates uploaded file binary/Office structure with automatic cleanup.
 */
const studyMaterialUploadMiddleware = (req, res, next) => {
  const singleUpload = studyMaterialMulter.single("file");

  singleUpload(req, res, async (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
          return res.status(400).json({
            success: false,
            message: `Study material file size must not exceed ${MAX_FILE_SIZE_MB} MB.`,
          });
        }
        return res.status(400).json({
          success: false,
          message: err.message || "File upload error.",
        });
      }

      return res.status(400).json({
        success: false,
        message: err.message || "Invalid file upload.",
      });
    }

    if (!req.file) {
      return next();
    }

    try {
      await validateUploadedFileContent(req.file);
      req.file.sanitizedOriginalName = sanitizeOriginalFileName(
        req.file.originalname
      );
      return next();
    } catch (validationError) {
      await safeDeleteFile(req.file.filename);
      return res.status(400).json({
        success: false,
        message:
          validationError.message ||
          "Uploaded file failed security content validation.",
      });
    }
  });
};

const isPreviewableMimeType = (mimeType) =>
  PREVIEWABLE_MIME_TYPES.has(String(mimeType || "").toLowerCase().trim());

module.exports = {
  PRIVATE_UPLOAD_ROOT,
  STUDY_MATERIAL_UPLOAD_DIR,
  MAX_FILE_SIZE_MB,
  MAX_FILE_SIZE_BYTES,
  ALLOWED_FILE_RULES,
  studyMaterialMulter,
  studyMaterialUploadMiddleware,
  validateUploadedFileContent,
  resolvePrivateFilePath,
  safeDeleteFile,
  sanitizeOriginalFileName,
  isPreviewableMimeType,
};