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

const server = app.listen(PORT, async () => {
  console.log(`API running at http://localhost:${PORT}`);
  // Connect eagerly so configuration problems show up at startup.
  connectDb().catch((error) => console.error("Database connection failed:", error.message));

  // On Windows another program can hold the same port without listen() failing,
  // and then it — not this API — answers requests. Detect that and say so.
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}/api/health`, { signal: AbortSignal.timeout(3000) });
    const body = await res.json().catch(() => null);
    if (body?.status !== "ok") throw new Error("unexpected response");
  } catch {
    console.error(
      `\n[server] Another program is answering on port ${PORT}, so requests won't reach this API.\n` +
        `         Close it, or set a different PORT in server/.env (the website follows it automatically).\n`,
    );
  }
});

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.error(`[server] Port ${PORT} is already in use. Set a different PORT in server/.env.`);
    process.exit(1);
  }
  throw error;
});
