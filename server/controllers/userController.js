/**
 * User controllers: registration, login and the authenticated user's own data.
 *
 * Routes: routes/userRoutes.js, mounted at /api/users.
 * Expected failures throw an HttpError; everything is answered as JSON
 * `{ message }` by middlewares/errorHandler.js.
 */
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import Resume from "../models/Resume.js";
import { badRequest, HttpError, notFound } from "../utils/httpError.js";
import { cleanString, isEmail, normalizeEmail } from "../utils/validate.js";

const INVALID_CREDENTIALS = "Invalid email or password";

// Signs the session token the client sends back in the Authorization header.
const generateToken = (userId) => {
  if (!process.env.JWT_SECRET) {
    throw new HttpError(500, "Server is not configured: JWT_SECRET is missing");
  }
  return jwt.sign({ userId: String(userId) }, process.env.JWT_SECRET, { expiresIn: "7d" });
};

/** The user document as sent to the client — never includes the password hash. */
const publicUser = (user) => {
  const { password: _password, ...rest } = user.toObject();
  return rest;
};

/**
 * POST /api/users/register — public (rate limited per IP).
 * Creates an account and signs the user in.
 *
 * Body:    { name, email, password }
 *          name ≤ 80 chars, valid email ≤ 254 chars, password 6–72 characters
 * 201:     { message, token, user }
 * 400:     invalid input · 409: email already registered
 */
export const registerUser = async (req, res) => {
  const { name, password } = req.body || {};
  const cleanName = cleanString(name);
  const email = normalizeEmail(req.body?.email);

  if (!cleanName || !email || typeof password !== "string" || !password) {
    throw badRequest("Name, email and password are required");
  }
  if (cleanName.length > 80) throw badRequest("Name must be at most 80 characters");
  if (!isEmail(email)) throw badRequest("Please enter a valid email address");
  if (password.length < 6) throw badRequest("Password must be at least 6 characters");
  // bcrypt only uses the first 72 bytes, so longer passwords would be silently truncated.
  if (Buffer.byteLength(password) > 72) throw badRequest("Password must be at most 72 characters");

  if (await User.exists({ email })) {
    throw new HttpError(409, "An account with this email already exists. Please log in instead.");
  }

  const newUser = new User({ name: cleanName, email, password: await bcrypt.hash(password, 10) });
  const token = generateToken(newUser._id); // before saving, so a config error can't leave a half-made account
  await newUser.save();

  return res.status(201).json({ message: "Account created", token, user: publicUser(newUser) });
};

/**
 * POST /api/users/login — public (failed attempts rate limited per email + IP).
 * Verifies credentials and issues a new token.
 *
 * Body:    { email, password }
 * 200:     { message, token, user }
 * 400:     missing fields, or "Invalid email or password" — the same message for
 *          an unknown email and a wrong password, so accounts can't be discovered.
 */
export const loginUser = async (req, res) => {
  const { password } = req.body || {};
  const email = normalizeEmail(req.body?.email);

  if (!email || typeof password !== "string" || !password) {
    throw badRequest("Please enter your email and password");
  }

  const user = await User.findOne({ email });
  if (!user || !(await user.comparePassword(password))) {
    throw badRequest(INVALID_CREDENTIALS);
  }

  return res.status(200).json({ message: "Logged in", token: generateToken(user._id), user: publicUser(user) });
};

/**
 * GET /api/users/data — authenticated.
 * Returns the profile of the user identified by the token.
 *
 * 200:     { user }
 * 404:     the user no longer exists.
 */
export const getUserById = async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) throw notFound("User not found");
  return res.status(200).json({ user: publicUser(user) });
};

/**
 * GET /api/users/resumes — authenticated.
 * Lists all of the user's resumes, most recently updated first.
 *
 * 200:     { resumes }
 */
export const getUserResumes = async (req, res) => {
  const resumes = await Resume.find({ userId: req.userId }).sort({ updatedAt: -1 });
  return res.status(200).json({ resumes });
};
