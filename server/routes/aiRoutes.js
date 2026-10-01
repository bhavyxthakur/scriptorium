/**
 * AI routes, mounted at /api/ai (see app.js).
 *
 * All routes require authentication. They call Groq (see configs/ai.js) to
 * rewrite text, import a resume from plain text,
 * or score a resume against an optional job description.
 */
import express from "express";
import protect from "../middlewares/authMiddleware.js";
import { aiLimiter } from "../middlewares/rateLimits.js";
import {
  analyzeResume,
  enhanceJobDescription,
  enhanceProfessionalSummary,
  uploadResume,
} from "../controllers/aiController.js";

const aiRouter = express.Router();

// protect + aiLimiter run for every route below (each call costs provider quota).
aiRouter.use(protect, aiLimiter);

aiRouter.post("/enhance-pro-sum", enhanceProfessionalSummary); // POST /api/ai/enhance-pro-sum
aiRouter.post("/enhance-job-desc", enhanceJobDescription); // POST /api/ai/enhance-job-desc
aiRouter.post("/upload-resume", uploadResume); // POST /api/ai/upload-resume
aiRouter.post("/analyze", analyzeResume); // POST /api/ai/analyze

export default aiRouter;
