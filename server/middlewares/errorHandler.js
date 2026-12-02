/**
 * Central error handling — the last middleware in app.js.
 *
 * Every error ends up here (Express 5 forwards errors thrown in async handlers
 * automatically) and is answered as JSON `{ message }` with a sensible status.
 * Internal details (stack traces, database messages, file paths) are logged on
 * the server and never sent to the client.
 */
import mongoose from "mongoose";
import multer from "multer";
import { HttpError } from "../utils/httpError.js";
import { MAX_PHOTO_MB } from "../configs/multer.js";

const DB_UNAVAILABLE = "Database unavailable. Please try again shortly.";

/** The database could not be reached (down, network problem, or a query queued while disconnected). */
const isDatabaseUnavailable = (err) =>
  ["MongooseServerSelectionError", "MongoServerSelectionError", "MongoNetworkError", "MongoNetworkTimeoutError"].includes(err?.name) ||
  /buffering timed out/i.test(err?.message || "");

const MULTER_MESSAGES = {
  LIMIT_FILE_SIZE: [413, `Photo is too large (maximum ${MAX_PHOTO_MB} MB). Please choose a smaller image.`],
  LIMIT_FIELD_VALUE: [413, "Request is too large"],
  LIMIT_FIELD_KEY: [400, "Invalid form field"],
  LIMIT_UNEXPECTED_FILE: [400, "Unexpected file field"],
};

/** Map any error to [status, client-safe message]. */
const describe = (err) => {
  if (err instanceof HttpError) return [err.status, err.message];

  // express.json() parsing problems
  if (err.type === "entity.parse.failed") return [400, "Request body is not valid JSON"];
  if (err.type === "entity.too.large") return [413, "Request is too large"];

  if (err instanceof multer.MulterError) return MULTER_MESSAGES[err.code] || [400, "Invalid upload"];

  // Mongoose: wrong type / failed schema validation — name the field, hide the internals
  if (err instanceof mongoose.Error.CastError) return [400, `Invalid value for "${err.path}"`];
  if (err instanceof mongoose.Error.ValidationError) {
    const first = Object.values(err.errors)[0];
    return [400, first?.kind === "maxlength" ? `"${first.path}" is too long` : `Invalid value for "${first?.path}"`];
  }

  if (isDatabaseUnavailable(err)) return [503, DB_UNAVAILABLE];

  // Duplicate key (e.g. two sign-ups with the same email at the same moment)
  if (err.code === 11000) return [409, "That already exists"];

  // Other client errors raised by Express/body-parser that are marked safe to expose
  if (err.expose && err.status >= 400 && err.status < 500) return [err.status, err.message];

  return [500, "Something went wrong. Please try again."];
};

// Express recognises error handlers by their four arguments, so `next` must stay.
export const errorHandler = (err, req, res, next) => {
  const [status, message] = describe(err);
  if (status >= 500) console.error(`[${req.method} ${req.originalUrl}]`, err);
  res.status(status).json({ message });
};

/** Unknown /api routes get JSON instead of Express's default HTML page. */
export const apiNotFound = (req, res) => res.status(404).json({ message: "Route not found" });
