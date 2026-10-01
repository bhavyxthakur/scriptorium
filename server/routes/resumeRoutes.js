/**
 * Resume routes, mounted at /api/resumes (see app.js).
 *
 * All routes require authentication and are scoped to the authenticated user,
 * except GET /public/:resumeId, which serves resumes their owner has published.
 */
import express from "express";
import protect from "../middlewares/authMiddleware.js";
import {
  createResume,
  deleteResume,
  duplicateResume,
  getPublicResumeById,
  getResumeById,
  updateResume,
} from "../controllers/resumeController.js";
import upload from "../configs/multer.js";

const resumeRouter = express.Router();

// Authenticated
resumeRouter.post("/create", protect, createResume); // POST   /api/resumes/create
// Accepts JSON or multipart/form-data with an optional "image" file (profile photo).
resumeRouter.put("/update", protect, upload.single("image"), updateResume); // PUT /api/resumes/update
resumeRouter.post("/duplicate/:resumeId", protect, duplicateResume); // POST   /api/resumes/duplicate/:resumeId
resumeRouter.delete("/delete/:resumeId", protect, deleteResume); // DELETE /api/resumes/delete/:resumeId
resumeRouter.get("/get/:resumeId", protect, getResumeById); // GET    /api/resumes/get/:resumeId

// Public (no token) — only returns resumes marked public
resumeRouter.get("/public/:resumeId", getPublicResumeById); // GET    /api/resumes/public/:resumeId

export default resumeRouter;
