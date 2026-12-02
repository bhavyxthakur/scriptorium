/**
 * Folder controllers: CRUD for the folders a user groups resumes into.
 *
 * Routes: routes/folderRoutes.js, mounted at /api/folders. All handlers run
 * behind the auth middleware and scope every query by req.userId, so a user
 * can never see or modify another user's folders. Malformed folder ids are
 * answered with 404, the same as "not found".
 */
import Folder from "../models/Folder.js";
import Resume from "../models/Resume.js";
import { badRequest, HttpError, notFound } from "../utils/httpError.js";
import { cleanString, isHexColor, isObjectId } from "../utils/validate.js";

// Case-insensitive comparisons for sorting and duplicate checks ("Jobs" = "jobs").
const CASE_INSENSITIVE = { locale: "en", strength: 2 };

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Validates a folder name and makes sure the user has no other folder with the same name. */
const checkName = async (userId, name, exceptId) => {
  const clean = cleanString(name);
  if (!clean) throw badRequest("Folder name is required");
  if (clean.length > 60) throw badRequest("Folder name must be at most 60 characters");

  const clash = await Folder.exists({
    userId,
    name: new RegExp(`^${escapeRegex(clean)}$`, "i"),
    ...(exceptId && { _id: { $ne: exceptId } }),
  });
  if (clash) throw new HttpError(409, `You already have a folder called "${clean}"`);
  return clean;
};

const checkColor = (color) => {
  if (!isHexColor(color)) throw badRequest("Folder colour must be a hex colour like #c9a45c");
  return color;
};

/**
 * GET /api/folders — authenticated.
 * Lists the user's folders alphabetically (case-insensitive).
 *
 * 200:     { folders }
 */
export const getFolders = async (req, res) => {
  const folders = await Folder.find({ userId: req.userId }).collation(CASE_INSENSITIVE).sort({ name: 1 });
  return res.status(200).json({ folders });
};

/**
 * POST /api/folders — authenticated.
 * Creates a folder. `color` is optional (the schema default is used otherwise).
 *
 * Body:    { name, color? }  (name: 1–60 characters, unique per user; color: hex)
 * 201:     { message, folder }
 * 400:     invalid name or colour · 409: duplicate name
 */
export const createFolder = async (req, res) => {
  const { name, color } = req.body || {};
  const folderData = { userId: req.userId, name: await checkName(req.userId, name) };
  if (color !== undefined && color !== "") folderData.color = checkColor(color);

  const folder = await Folder.create(folderData);
  return res.status(201).json({ message: "Folder created", folder });
};

/**
 * PUT /api/folders/:folderId — authenticated.
 * Renames and/or recolours a folder; omitted fields are left unchanged.
 *
 * Body:    { name?, color? }
 * 200:     { message, folder }
 * 400:     invalid name or colour · 404: no such folder · 409: duplicate name
 */
export const updateFolder = async (req, res) => {
  const { folderId } = req.params;
  const { name, color } = req.body || {};
  if (!isObjectId(folderId)) throw notFound("Folder not found");

  const updates = {};
  if (name !== undefined) updates.name = await checkName(req.userId, name, folderId);
  if (color !== undefined) updates.color = checkColor(color);

  const folder = await Folder.findOneAndUpdate({ userId: req.userId, _id: folderId }, { $set: updates }, {
    new: true,
    runValidators: true,
  });
  if (!folder) throw notFound("Folder not found");

  return res.status(200).json({ message: "Folder updated", folder });
};

/**
 * DELETE /api/folders/:folderId — authenticated.
 * Deletes a folder. Its resumes are kept and become unfiled (folderId: null).
 *
 * 200:     { message }
 * 404:     no such folder owned by the user.
 */
export const deleteFolder = async (req, res) => {
  const { folderId } = req.params;
  if (!isObjectId(folderId)) throw notFound("Folder not found");

  // Unfile the resumes first: if the request fails halfway, the folder still
  // exists (and can be deleted again) instead of resumes pointing at a folder
  // that is gone. Unfiling is not an edit, so "last edited" times are kept.
  await Resume.updateMany({ userId: req.userId, folderId }, { $set: { folderId: null } }, { timestamps: false });

  const folder = await Folder.findOneAndDelete({ userId: req.userId, _id: folderId });
  if (!folder) throw notFound("Folder not found");

  return res.status(200).json({ message: "Folder deleted" });
};
