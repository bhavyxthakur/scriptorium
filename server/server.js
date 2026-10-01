/**
 * Local entry point: loads server/.env, starts the HTTP server and — when a
 * production build of the client exists — serves it too, so `npm start`
 * runs the whole app on a single port.
 */
import "dotenv/config"; // must run before app.js reads process.env
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import express from "express";
import app from "./app.js";
import connectDb from "./configs/db.js";

const PORT = process.env.PORT || 3000;
const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../client/dist");

if (process.env.NODE_ENV === "production" && fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  // Single-page app: every non-API route returns index.html.
  app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(clientDist, "index.html")));
}

app.listen(PORT, () => {
  console.log(`API running at http://localhost:${PORT}`);
  // Connect eagerly so configuration problems show up at startup.
  connectDb().catch((error) => console.error("Database connection failed:", error.message));
});
