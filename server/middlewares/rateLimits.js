/**
 * Rate limiters — protect sign-in from password guessing and cap how often the
 * expensive AI endpoints and account creation can be called.
 *
 * Limits can be tuned with env vars (the test runner raises the sign-up limit,
 * because the suites create hundreds of accounts from one machine):
 *   RATE_LIMIT_LOGIN     failed sign-ins per email+IP per 15 min  (default 10);
 *                        also failed password checks per signed-in user on the
 *                        change-password and delete-account endpoints
 *   RATE_LIMIT_REGISTER  sign-ups per IP per hour                  (default 20)
 *   RATE_LIMIT_AI        AI requests per user per 10 min           (default 30)
 *
 * Note: counters live in memory, so on serverless hosting each instance keeps
 * its own count. A shared store (e.g. Redis) would make limits global.
 */
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { normalizeEmail } from "../utils/validate.js";

const limitFromEnv = (name, fallback) => Number(process.env[name]) || fallback;

const jsonHandler = (message) => (req, res, next, options) =>
  res.status(options.statusCode).json({ message });

const common = { standardHeaders: "draft-8", legacyHeaders: false };

/** Counts only *failed* attempts, per account and IP, so a real user isn't locked out by others. */
export const loginLimiter = rateLimit({
  ...common,
  windowMs: 15 * 60 * 1000,
  limit: limitFromEnv("RATE_LIMIT_LOGIN", 10),
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `${ipKeyGenerator(req.ip)}:${normalizeEmail(req.body?.email)}`,
  handler: jsonHandler("Too many failed log-in attempts. Please wait 15 minutes and try again."),
});

/**
 * Change password / delete account: counts failed attempts (wrong current
 * password, invalid input) per signed-in user, so a stolen session can't be
 * used to guess the password. Runs after `protect`.
 */
export const accountLimiter = rateLimit({
  ...common,
  windowMs: 15 * 60 * 1000,
  limit: limitFromEnv("RATE_LIMIT_LOGIN", 10),
  skipSuccessfulRequests: true,
  keyGenerator: (req) => req.userId || ipKeyGenerator(req.ip),
  handler: jsonHandler("Too many incorrect password attempts. Please wait 15 minutes and try again."),
});

export const registerLimiter = rateLimit({
  ...common,
  windowMs: 60 * 60 * 1000,
  limit: limitFromEnv("RATE_LIMIT_REGISTER", 20),
  handler: jsonHandler("Too many accounts created from this network. Please try again later."),
});

/** Runs after `protect`, so it can count per signed-in user. */
export const aiLimiter = rateLimit({
  ...common,
  windowMs: 10 * 60 * 1000,
  limit: limitFromEnv("RATE_LIMIT_AI", 30),
  keyGenerator: (req) => req.userId || ipKeyGenerator(req.ip),
  handler: jsonHandler("You're using the AI features very quickly. Please wait a few minutes."),
});
