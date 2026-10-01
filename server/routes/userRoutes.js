/**
 * User routes, mounted at /api/users (see app.js).
 *
 * Registration and login are public and return a JWT; the remaining routes
 * require that token (see middlewares/authMiddleware.js).
 */
import express from "express";
import {
  getUserById,
  getUserResumes,
  loginUser,
  registerUser,
} from "../controllers/userController.js";
import protect from "../middlewares/authMiddleware.js";
import { loginLimiter, registerLimiter } from "../middlewares/rateLimits.js";

const userRouter = express.Router();

// Public
userRouter.post("/register", registerLimiter, registerUser); // POST /api/users/register
userRouter.post("/login", loginLimiter, loginUser); // POST /api/users/login

// Authenticated
userRouter.get("/data", protect, getUserById); // GET /api/users/data
userRouter.get("/resumes", protect, getUserResumes); // GET /api/users/resumes

export default userRouter;
