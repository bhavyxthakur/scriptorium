/**
 * Folder model — a user-defined group for organising resumes on the dashboard.
 *
 * Resumes reference a folder through Resume.folderId; deleting a folder moves
 * its resumes back to "unfiled" (folderId: null) rather than deleting them.
 */
import mongoose from "mongoose";

const FolderSchema = new mongoose.Schema(
  {
    // Owner; every folder query is scoped by this field.
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    // Display name shown in the dashboard sidebar.
    name: { type: String, required: true, trim: true, maxlength: 60 },
    // Hex colour used for the folder's badge in the UI.
    color: { type: String, default: "#c9a45c", match: /^#([0-9a-f]{3}|[0-9a-f]{6})$/i },
  },
  { timestamps: true }
);

// Folder lists are per user, sorted by name; name-clash checks also filter by user.
FolderSchema.index({ userId: 1, name: 1 });

const Folder = mongoose.model("Folder", FolderSchema);

export default Folder;
