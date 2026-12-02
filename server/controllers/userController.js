/**
 * User controllers: registration, login, the authenticated user's own data and
 * account settings (name, password, deleting the account).
 *
 * Routes: routes/userRoutes.js, mounted at /api/users.
 * Expected failures throw an HttpError; everything is answered as JSON
 * `{ message }` by middlewares/errorHandler.js.
 */
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import Resume from "../models/Resume.js";
import Folder from "../models/Folder.js";
import { badRequest, HttpError, notFound } from "../utils/httpError.js";
import { configMessage } from "../utils/env.js";
import { cleanString, isEmail, normalizeEmail } from "../utils/validate.js";

const INVALID_CREDENTIALS = "Invalid email or password";
const WRONG_PASSWORD = "Current password is incorrect";

// A valid bcrypt hash (cost 10) of a throwaway string. Login compares against it
// when the email is unknown, so both cases take the same time and response
// timing doesn't reveal which emails have accounts.
const DUMMY_HASH = "$2b$10$CVes6.dPAIxPguNczmSszuAxLp6eqYRUaQ3VTfzX.4kMgw5xh9.gO";

// Signs the session token the client sends back in the Authorization header.
// It carries the user's tokenVersion; see middlewares/authMiddleware.js.
const generateToken = (user) => {
  if (!process.env.JWT_SECRET) {
    throw new HttpError(500, configMessage("Server is not configured: JWT_SECRET is missing", "Something went wrong. Please try again."));
  }
  return jwt.sign({ userId: String(user._id), tokenVersion: user.tokenVersion ?? 0 }, process.env.JWT_SECRET, { expiresIn: "7d" });
};

/** The user document as sent to the client — never includes the password hash or token version. */
const publicUser = (user) => {
  const { password: _password, tokenVersion: _tokenVersion, ...rest } = user.toObject();
  return rest;
};

/** Password rules shared by sign-up and password change. Returns an error message or null. */
const passwordProblem = (password) => {
  if (password.length < 6) return "Password must be at least 6 characters";
  // bcrypt only uses the first 72 bytes, so longer passwords would be silently truncated.
  if (Buffer.byteLength(password) > 72) return "Password must be at most 72 characters";
  return null;
};

/** Loads the signed-in user and checks `password` against it (401 when wrong). */
const verifyPassword = async (userId, password) => {
  if (typeof password !== "string" || !password) throw badRequest("Please enter your current password");
  const user = await User.findById(userId);
  if (!user) throw notFound("User not found");
  if (!(await user.comparePassword(password))) throw new HttpError(401, WRONG_PASSWORD);
  return user;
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
  const problem = passwordProblem(password);
  if (problem) throw badRequest(problem);

  if (await User.exists({ email })) {
    throw new HttpError(409, "An account with this email already exists. Please log in instead.");
  }

  const newUser = new User({ name: cleanName, email, password: await bcrypt.hash(password, 10) });
  const token = generateToken(newUser); // before saving, so a config error can't leave a half-made account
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
  if (!user) {
    await bcrypt.compare(password, DUMMY_HASH); // same work as a real check (see DUMMY_HASH)
    throw badRequest(INVALID_CREDENTIALS);
  }
  if (!(await user.comparePassword(password))) throw badRequest(INVALID_CREDENTIALS);

  return res.status(200).json({ message: "Logged in", token: generateToken(user), user: publicUser(user) });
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
 * Lists all of the user's resumes, most recently updated first. Full documents
 * are returned on purpose: the workspace renders live thumbnails from them.
 *
 * 200:     { resumes }
 */
export const getUserResumes = async (req, res) => {
  const resumes = await Resume.find({ userId: req.userId }).sort({ updatedAt: -1 });
  return res.status(200).json({ resumes });
};

/**
 * PUT /api/users/me — authenticated.
 * Changes the signed-in user's display name.
 *
 * Body:    { name }  (trimmed, 1–80 characters)
 * 200:     { user }  (same shape as GET /api/users/data)
 * 400:     missing, blank or too long name.
 */
export const updateProfile = async (req, res) => {
  const name = cleanString(req.body?.name);
  if (!name) throw badRequest("Please enter your name");
  if (name.length > 80) throw badRequest("Name must be at most 80 characters");

  const user = await User.findByIdAndUpdate(req.userId, { $set: { name } }, { new: true, runValidators: true });
  if (!user) throw notFound("User not found");
  return res.status(200).json({ user: publicUser(user) });
};

/**
 * PUT /api/users/password — authenticated (failed attempts rate limited per user).
 * Changes the password and signs out every other device: the token version is
 * bumped, so older tokens stop working, and a fresh token is returned for the
 * browser that made the change.
 *
 * Body:    { currentPassword, newPassword }  (newPassword 6–72 characters)
 * 200:     { message: "Password updated", token }
 * 400:     missing fields or invalid new password · 401: current password is incorrect
 */
export const changePassword = async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (typeof newPassword !== "string" || !newPassword) throw badRequest("Please enter a new password");
  const problem = passwordProblem(newPassword);
  if (problem) throw badRequest(problem);

  const user = await verifyPassword(req.userId, currentPassword);
  const updated = await User.findByIdAndUpdate(
    user._id,
    { $set: { password: await bcrypt.hash(newPassword, 10) }, $inc: { tokenVersion: 1 } },
    { new: true },
  );
  if (!updated) throw notFound("User not found");

  return res.status(200).json({ message: "Password updated", token: generateToken(updated) });
};

/**
 * DELETE /api/users/me — authenticated (failed attempts rate limited per user).
 * Permanently deletes the account with all of its resumes and folders.
 *
 * Body:    { password }  (the current password, as confirmation)
 * 200:     { message: "Account deleted" }
 * 400:     password missing · 401: password is incorrect
 */
export const deleteAccount = async (req, res) => {
  const user = await verifyPassword(req.userId, req.body?.password);

  await Resume.deleteMany({ userId: user._id });
  await Folder.deleteMany({ userId: user._id });
  await User.deleteOne({ _id: user._id });

  return res.status(200).json({ message: "Account deleted" });
};
