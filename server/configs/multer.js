/**
 * Multer instance for multipart/form-data requests (profile-photo uploads on
 * PUT /api/resumes/update).
 *
 * Files are kept in memory (never written to disk, so nothing can pile up in
 * the temp folder, and it works on read-only serverless file systems), limited
 * to 4 MB (Vercel rejects whole requests above 4.5 MB, so a bigger limit could
 * never be reached there), and only JPEG/PNG/WebP images are accepted. The controller sends the
 * buffer straight to ImageKit.
 */
import multer from "multer";
import { HttpError } from "../utils/httpError.js";

export const MAX_PHOTO_MB = 4;

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_PHOTO_MB * 1024 * 1024, // the photo
    fieldSize: 1024 * 1024, // the resumeData JSON sent alongside it
    files: 1,
  },
  fileFilter: (req, file, accept) => {
    if (ALLOWED_TYPES.includes(file.mimetype)) return accept(null, true);
    accept(new HttpError(415, "Photo must be a JPEG, PNG or WebP image"));
  },
});

export default upload;
