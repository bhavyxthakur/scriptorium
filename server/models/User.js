/**
 * User model — an account that owns resumes and folders.
 *
 * Passwords are stored as bcrypt hashes (hashed in userController before
 * saving); controllers leave out `password` and `tokenVersion` before sending a
 * user to the client.
 */
import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const UserSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    // Stored trimmed and lower-cased so lookups are case-insensitive; unique index.
    email: { type: String, required: true, unique: true, trim: true, lowercase: true, maxlength: 254 },
    // bcrypt hash, never the plain-text password.
    password: { type: String, required: true },
    // Part of every session token (JWT). Bumped when the password changes, which
    // signs out every other device: their tokens carry the old number.
    tokenVersion: { type: Number, default: 0 },
  },
  { timestamps: true }
);

/** Resolves true when `password` matches this user's stored bcrypt hash (async, so it doesn't block the server). */
UserSchema.methods.comparePassword = function (password) {
  return bcrypt.compare(password, this.password);
};

const User = mongoose.model("User", UserSchema);

export default User;
