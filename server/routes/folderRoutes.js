/**
 * Folder routes, mounted at /api/folders (see app.js).
 *
 * Folders let a user group their resumes. Every route requires authentication
 * and only ever touches folders owned by the authenticated user.
 */
import express from "express";
import protect from "../middlewares/authMiddleware.js";
import {
  createFolder,
  deleteFolder,
  getFolders,
  updateFolder,
} from "../controllers/folderController.js";

const folderRouter = express.Router();

folderRouter.get("/", protect, getFolders); // GET    /api/folders
folderRouter.post("/", protect, createFolder); // POST   /api/folders
folderRouter.put("/:folderId", protect, updateFolder); // PUT    /api/folders/:folderId
folderRouter.delete("/:folderId", protect, deleteFolder); // DELETE /api/folders/:folderId

export default folderRouter;
