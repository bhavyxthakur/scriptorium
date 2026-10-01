/**
 * Vercel serverless entry point.
 *
 * vercel.json rewrites every /api/* request to this function, which hands it to
 * the shared Express app. Environment variables come from the Vercel project
 * settings (no .env file is used in production).
 */
import app from "../server/app.js";

export default app;
