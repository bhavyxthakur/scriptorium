/**
 * User routes, mounted at /api/users (see app.js).
 *
 * Registration and login are public and return a JWT; the remaining routes
 * (incl. the account settings: name, password, account deletion) require that token (see middlewares/authMiddleware.js).
 */
import express from "express";
import {
  changePassword,
  deleteAccount,
  getUserById,
  getUserResumes,
  loginUser,
  registerUser,
  updateProfile,
} from "../controllers/userController.js";
import protect from "../middlewares/authMiddleware.js";
import { accountLimiter, loginLimiter, registerLimiter } from "../middlewares/rateLimits.js";

const userRouter = express.Router();

// Public
userRouter.post("/register", registerLimiter, registerUser); // POST /api/users/register
userRouter.post("/login", loginLimiter, loginUser); // POST /api/users/login

// Authenticated
userRouter.get("/data", protect, getUserById); // GET /api/users/data
userRouter.get("/resumes", protect, getUserResumes); // GET /api/users/resumes

// Account settings
userRouter.put("/me", protect, updateProfile); // PUT    /api/users/me
userRouter.put("/password", protect, accountLimiter, changePassword); // PUT    /api/users/password
userRouter.delete("/me", protect, accountLimiter, deleteAccount); // DELETE /api/users/me

export default userRouter;
