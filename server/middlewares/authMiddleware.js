/**
 * Authentication middleware for protected routes.
 *
 * Accepts the JWT from /api/users/register or /login in the `Authorization`
 * header, either raw (what this app's client sends) or as `Bearer <token>`.
 * The token must be validly signed with JWT_SECRET, unexpired, and belong to a
 * user that still exists — a deleted account's token stops working at once.
 * On success the user's id is exposed to handlers as `req.userId`.
 *
 * Responds 401 { message } otherwise.
 */
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { HttpError } from "../utils/httpError.js";
import { isObjectId } from "../utils/validate.js";

const protect = async (req, res, next) => {
  const header = req.headers.authorization;
  const token = typeof header === "string" ? header.replace(/^Bearer\s+/i, "").trim() : "";
  if (!token) {
    return res.status(401).json({ message: "Not authorized" });
  }

  if (!process.env.JWT_SECRET) {
    throw new HttpError(500, "Server is not configured: JWT_SECRET is missing");
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ message: "Your session has expired. Please log in again." });
  }

  // isObjectId (not mongoose.isValidObjectId) because only string ids are valid
  // here — mongoose also accepts numbers, which would then fail the lookup.
  if (!isObjectId(payload?.userId) || !(await User.exists({ _id: payload.userId }))) {
    return res.status(401).json({ message: "Your account no longer exists. Please log in again." });
  }

  req.userId = payload.userId;
  next();
};

export default protect;
