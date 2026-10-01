/**
 * Express application — middleware and routes, without starting a listener.
 *
 * Two entry points share this app:
 *   - server/server.js  → local development / self-hosting (app.listen)
 *   - api/index.js      → Vercel serverless function
 */
import express from "express";
import cors from "cors";
import connectDb from "./configs/db.js";
import userRouter from "./routes/userRoutes.js";
import resumeRouter from "./routes/resumeRoutes.js";
import folderRouter from "./routes/folderRoutes.js";
import aiRouter from "./routes/aiRoutes.js";
import { apiNotFound, errorHandler } from "./middlewares/errorHandler.js";

const app = express();

app.disable("x-powered-by"); // don't advertise the framework

// Basic security headers on every API response: browsers must not guess
// content types, may not frame the API, and get only the origin as referrer.
app.use((req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
  });
  next();
});
// Behind Vercel's proxy, trust the first hop so rate limits see the real client IP.
if (process.env.VERCEL || process.env.TRUST_PROXY) app.set("trust proxy", 1);

// CORS_ORIGIN (comma-separated) restricts which sites may call the API.
// Unset = allow all, which is fine because auth uses a bearer token, not cookies.
const allowedOrigins = process.env.CORS_ORIGIN?.split(",").map((o) => o.trim());
app.use(cors({ origin: allowedOrigins?.length ? allowedOrigins : true }));
app.use(express.json({ limit: "1mb" }));

// Liveness check; registered before the DB middleware so it works without a database.
app.get("/api/health", (req, res) => res.json({ status: "ok" }));

// Make sure the database is connected before any route touches a model.
app.use("/api", async (req, res, next) => {
  try {
    await connectDb();
    next();
  } catch (error) {
    console.error("Database connection failed:", error.message);
    res.status(503).json({ message: "Database unavailable. Please try again shortly." });
  }
});

app.use("/api/users", userRouter);
app.use("/api/resumes", resumeRouter);
app.use("/api/folders", folderRouter);
app.use("/api/ai", aiRouter);

// Unknown API routes, then every error, answered as JSON { message }.
app.use("/api", apiNotFound);
app.use(errorHandler);

export default app;
