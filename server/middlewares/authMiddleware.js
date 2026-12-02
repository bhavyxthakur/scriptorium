/**
 * Authentication middleware for protected routes.
 *
 * Accepts the JWT from /api/users/register or /login in the `Authorization`
 * header, either raw (what this app's client sends) or as `Bearer <token>`.
 * The token must be validly signed with JWT_SECRET, unexpired, and belong to a
 * user that still exists — a deleted account's token stops working at once —
 * and carry the user's current `tokenVersion` (tokens issued before a password
 * change are refused; tokens from before versions existed count as version 0).
 * On success the user's id is exposed to handlers as `req.userId`.
 *
 * Responds 401 { message } otherwise.
 */
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { HttpError } from "../utils/httpError.js";
import { configMessage } from "../utils/env.js";
import { isObjectId } from "../utils/validate.js";

const protect = async (req, res, next) => {
  const header = req.headers.authorization;
  const token = typeof header === "string" ? header.replace(/^Bearer\s+/i, "").trim() : "";
  if (!token) {
    return res.status(401).json({ message: "Not authorized" });
  }

  if (!process.env.JWT_SECRET) {
    throw new HttpError(500, configMessage("Server is not configured: JWT_SECRET is missing", "Something went wrong. Please try again."));
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ message: "Your session has expired. Please log in again." });
  }

  // isObjectId (not mongoose.isValidObjectId) because only string ids are valid
  // here — mongoose also accepts numbers, which would then fail the lookup.
  const user = isObjectId(payload?.userId) ? await User.findById(payload.userId).select("tokenVersion").lean() : null;
  if (!user) {
    return res.status(401).json({ message: "Your account no longer exists. Please log in again." });
  }
  if ((payload.tokenVersion ?? 0) !== (user.tokenVersion ?? 0)) {
    return res.status(401).json({ message: "You were signed out because your password was changed. Please log in again." });
  }

  req.userId = payload.userId;
  next();
};

export default protect;
