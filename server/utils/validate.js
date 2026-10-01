/**
 * Small, dependency-free validation helpers shared by the controllers.
 */
import mongoose from "mongoose";

/** A plain `{}` object — not null, not an array, not a class instance. */
export const isPlainObject = (value) =>
  value !== null && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype;

/** A well-formed MongoDB ObjectId string. */
export const isObjectId = (value) => typeof value === "string" && mongoose.isValidObjectId(value);

/** Pragmatic email check: something@something.tld, no spaces. */
export const isEmail = (value) =>
  typeof value === "string" && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);

/** `#rgb` or `#rrggbb`. */
export const isHexColor = (value) => typeof value === "string" && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value);

/** Emails are case-insensitive and often arrive with stray spaces or auto-capitalisation. */
export const normalizeEmail = (email) => (typeof email === "string" ? email.trim().toLowerCase() : "");

/** Trimmed string, or "" for anything that isn't a string. */
export const cleanString = (value) => (typeof value === "string" ? value.trim() : "");

/**
 * True when any key at any depth starts with "$" (MongoDB operator injection).
 * Walks the value with an explicit stack instead of recursion, so a hostile,
 * deeply nested body (JSON allows ~500,000 levels in 1 MB) can't overflow the
 * call stack and crash the request with a 500.
 */
export const hasOperatorKeys = (value) => {
  const stack = [value];
  while (stack.length) {
    const current = stack.pop();
    if (!current || typeof current !== "object") continue;
    for (const key of Object.keys(current)) {
      if (key.startsWith("$")) return true;
      stack.push(current[key]);
    }
  }
  return false;
};
