/**
 * Resume controllers: create, read, update (incl. profile-photo upload),
 * duplicate and delete resumes.
 *
 * Routes: routes/resumeRoutes.js, mounted at /api/resumes. Every handler except
 * getPublicResumeById runs behind the auth middleware and scopes its query by
 * req.userId, so users can only reach their own resumes.
 *
 * Security note: client data is never passed to MongoDB as-is. `buildResumeUpdate`
 * copies only known fields, checks their types and produces a `$set` object,
 * so a request can't smuggle in MongoDB operators (`$set`, `$unset`, …) or
 * change fields like `userId`.
 */
import { toFile } from "@imagekit/nodejs";
import { getImageKit, PHOTO_UNAVAILABLE } from "../configs/imageKit.js";
import Resume from "../models/Resume.js";
import Folder from "../models/Folder.js";
import { badRequest, HttpError, notFound } from "../utils/httpError.js";
import { isProduction } from "../utils/env.js";
import { cleanString, hasOperatorKeys, isHexColor, isObjectId, isPlainObject } from "../utils/validate.js";

const DEFAULT_TITLE = "Untitled Resume";
const RESUME_NOT_FOUND = "Resume not found";
const EDIT_CONFLICT = "This resume was changed in another tab or window. Reload to get the latest version.";

/* ─────────────────────────── Input sanitising ─────────────────────────── */

// Links rendered in templates must never be able to run script, so only web,
// email and phone links are kept ("linkedin.com/in/jane" has no scheme and is
// fine). Browsers ignore whitespace and control characters inside a scheme —
// "java\tscript:" still runs — so those are removed before the check.
// The client applies the same rule when rendering (client/src/configs/links.js).
const LINK_SCHEMES = new Set(["http", "https", "mailto", "tel"]);
// eslint-disable-next-line no-control-regex -- matching control characters is the point
const INVISIBLE = /[\u0000- \u007f]/g;

export const safeUrl = (value) => {
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(value.replace(INVISIBLE, ""))?.[1];
  // "jane.dev:8080" has a dot before the colon: a host and port, not a scheme.
  if (!scheme || scheme.includes(".") || LINK_SCHEMES.has(scheme.toLowerCase())) return value;
  return "";
};

export const PERSONAL_FIELDS = ["image", "full_name", "profession", "email", "phone", "location", "linkedin", "github", "website"];
const URL_FIELDS = new Set(["image", "linkedin", "github", "website", "link", "credential_url", "url"]);

// Allowed fields for each list section: field → "string" | "boolean" | "date".
export const SECTION_FIELDS = {
  experience: { company: "string", position: "string", start_date: "string", end_date: "string", description: "string", is_current: "boolean" },
  project: { name: "string", type: "string", description: "string", link: "string" },
  education: { institution: "string", degree: "string", field: "string", graduation_date: "string", gpa: "string" },
  certification: { certificate_name: "string", issuer: "string", issue_date: "date", credential_url: "string", description: "string" },
  links: { label: "string", url: "string" },
};

// Upper bounds for the free-form lists, so one resume can't grow without limit.
export const MAX_ITEMS = { links: 20, achievements: 50 };
const RESUME_TYPES = new Set(["standard", "fresher"]);

const toText = (value, path) => {
  if (value === null || value === undefined) return "";
  if (typeof value !== "string") throw badRequest(`Invalid value for "${path}"`);
  return URL_FIELDS.has(path.split(".").pop()) ? safeUrl(value) : value;
};

const toSectionItem = (item, section, index) => {
  if (!isPlainObject(item)) throw badRequest(`Invalid entry in "${section}"`);
  const clean = {};
  if (isObjectId(item._id)) clean._id = item._id; // keep existing entry ids stable

  for (const [field, type] of Object.entries(SECTION_FIELDS[section])) {
    if (!(field in item)) continue;
    const value = item[field];
    const path = `${section}.${index}.${field}`;
    if (type === "boolean") {
      if (typeof value !== "boolean" && value != null) throw badRequest(`Invalid value for "${path}"`);
      clean[field] = Boolean(value);
    } else if (type === "date") {
      // Month inputs send "YYYY-MM"; empty means no date.
      if (value && (typeof value !== "string" || Number.isNaN(Date.parse(value)))) {
        throw badRequest(`Invalid date for "${path}"`);
      }
      clean[field] = value || null;
    } else {
      clean[field] = toText(value, path);
    }
  }
  return clean;
};

/**
 * Turn untrusted `resumeData` into a safe `$set` update.
 * Unknown fields are ignored; wrong types are rejected with 400.
 */
export const buildResumeUpdate = async (data, userId) => {
  if (data === undefined || data === null) return {};
  if (!isPlainObject(data) || hasOperatorKeys(data)) throw badRequest("Invalid resume data");

  const set = {};

  if ("title" in data) {
    if (typeof data.title !== "string" && typeof data.title !== "number") throw badRequest('Invalid value for "title"');
    const title = String(data.title).trim();
    if (title.length > 120) throw badRequest("Title must be at most 120 characters");
    set.title = title || DEFAULT_TITLE;
  }

  if ("public" in data) {
    if (typeof data.public !== "boolean") throw badRequest('Invalid value for "public"');
    set.public = data.public;
  }

  if ("resume_type" in data) {
    if (!RESUME_TYPES.has(data.resume_type)) throw badRequest('"resume_type" must be "standard" or "fresher"');
    set.resume_type = data.resume_type;
  }

  for (const key of ["template", "font_family"]) {
    if (key in data) {
      const value = cleanString(data[key]);
      if (!value || value.length > 50) throw badRequest(`Invalid value for "${key}"`);
      set[key] = value;
    }
  }

  if ("accent_color" in data) {
    if (!isHexColor(data.accent_color)) throw badRequest("Accent colour must be a hex colour like #1e3a8a");
    set.accent_color = data.accent_color;
  }

  if ("professional_summary" in data) set.professional_summary = toText(data.professional_summary, "professional_summary");

  if ("skills" in data) {
    if (!Array.isArray(data.skills) || data.skills.some((s) => typeof s !== "string")) {
      throw badRequest('"skills" must be a list of text values');
    }
    // Trim, drop blanks and remove case-insensitive duplicates (first spelling wins).
    const seen = new Set();
    set.skills = [];
    for (const skill of data.skills.map((s) => s.trim())) {
      if (skill && !seen.has(skill.toLowerCase())) {
        seen.add(skill.toLowerCase());
        set.skills.push(skill);
      }
    }
  }

  if ("achievements" in data) {
    if (!Array.isArray(data.achievements) || data.achievements.some((a) => typeof a !== "string")) {
      throw badRequest('"achievements" must be a list of text values');
    }
    set.achievements = data.achievements.map((a) => a.trim()).filter(Boolean);
    if (set.achievements.length > MAX_ITEMS.achievements) throw badRequest(`At most ${MAX_ITEMS.achievements} achievements`);
  }

  if ("personal_info" in data) {
    if (!isPlainObject(data.personal_info)) throw badRequest('"personal_info" must be an object');
    // Dotted paths update only the fields sent, instead of replacing the whole object.
    for (const field of PERSONAL_FIELDS) {
      if (field in data.personal_info) {
        set[`personal_info.${field}`] = toText(data.personal_info[field], `personal_info.${field}`);
      }
    }
  }

  for (const section of Object.keys(SECTION_FIELDS)) {
    if (!(section in data)) continue;
    if (!Array.isArray(data[section])) throw badRequest(`"${section}" must be a list`);
    if (data[section].length > (MAX_ITEMS[section] ?? Infinity)) throw badRequest(`At most ${MAX_ITEMS[section]} ${section}`);
    set[section] = data[section].map((item, i) => toSectionItem(item, section, i));
  }
  // A link without a usable URL (missing, blank, or unsafe and emptied) is dropped entirely.
  if (set.links) set.links = set.links.filter((link) => link.url?.trim());

  if ("folderId" in data) {
    const { folderId } = data;
    if (folderId === "" || folderId === null) {
      set.folderId = null;
    } else if (!isObjectId(folderId) || !(await Folder.exists({ userId, _id: folderId }))) {
      throw badRequest("Folder not found");
    } else {
      set.folderId = folderId;
    }
  }

  return set;
};

/* ─────────────────────────────── Handlers ─────────────────────────────── */

/**
 * POST /api/resumes/create — authenticated.
 * Creates an empty resume owned by the user.
 *
 * Body:    { title?, resume_type? }  (blank or omitted title → "Untitled Resume"; max 120
 *          characters; resume_type "standard" (default) or "fresher")
 * 201:     { message, resume }
 *
 * A fresher resume starts on the "graduate" template, which puts education and
 * projects first (template ids are defined in client/src/configs/design.js).
 */
export const createResume = async (req, res) => {
  const update = await buildResumeUpdate(
    { title: req.body?.title ?? DEFAULT_TITLE, resume_type: req.body?.resume_type ?? "standard" },
    req.userId,
  );
  const fresher = update.resume_type === "fresher";
  const resume = await Resume.create({
    userId: req.userId,
    title: update.title,
    resume_type: update.resume_type,
    ...(fresher && { template: "graduate" }),
  });
  return res.status(201).json({ message: "Resume created", resume });
};

/**
 * DELETE /api/resumes/delete/:resumeId — authenticated.
 * Deletes one of the user's resumes.
 *
 * 200:     { message }
 * 404:     no such resume owned by the user.
 */
export const deleteResume = async (req, res) => {
  const { resumeId } = req.params;
  if (!isObjectId(resumeId)) throw notFound(RESUME_NOT_FOUND);

  const deleted = await Resume.findOneAndDelete({ userId: req.userId, _id: resumeId });
  if (!deleted) throw notFound(RESUME_NOT_FOUND);

  return res.status(200).json({ message: "Resume deleted" });
};

/**
 * POST /api/resumes/duplicate/:resumeId — authenticated.
 * Copies one of the user's resumes into a new, private resume in the same folder.
 *
 * Body:    { title? }  (defaults to "<original title> (copy)")
 * 201:     { message, resume }
 * 404:     no such resume owned by the user.
 */
export const duplicateResume = async (req, res) => {
  const { resumeId } = req.params;
  if (!isObjectId(resumeId)) throw notFound(RESUME_NOT_FOUND);

  const original = await Resume.findOne({ userId: req.userId, _id: resumeId }).lean();
  if (!original) throw notFound(RESUME_NOT_FOUND);

  const { _id, __v, createdAt, updatedAt, ...content } = original;

  // Let MongoDB generate fresh ids for the copied list entries.
  for (const key of Object.keys(SECTION_FIELDS)) {
    if (Array.isArray(content[key])) content[key] = content[key].map(({ _id: _entryId, ...item }) => item);
  }

  const requested = cleanString(req.body?.title);
  const title = (requested || `${original.title} (copy)`).slice(0, 120);

  const resume = await Resume.create({ ...content, userId: req.userId, title, public: false });
  return res.status(201).json({ message: "Resume duplicated", resume });
};

/**
 * GET /api/resumes/get/:resumeId — authenticated.
 * Returns one of the user's resumes for editing.
 *
 * 200:     { resume }  (includes `updatedAt`, which the editor sends back as
 *          `expectedUpdatedAt` when saving — see updateResume)
 * 404:     no such resume owned by the user.
 */
export const getResumeById = async (req, res) => {
  const { resumeId } = req.params;
  if (!isObjectId(resumeId)) throw notFound(RESUME_NOT_FOUND);

  const resume = await Resume.findOne({ userId: req.userId, _id: resumeId }).select("-__v -createdAt");
  if (!resume) throw notFound(RESUME_NOT_FOUND);

  return res.status(200).json({ resume });
};

/**
 * GET /api/resumes/public/:resumeId — public (no token).
 * Returns a resume only if its owner has made it public. Internal fields
 * (owner id, folder) are not exposed on the share link.
 *
 * 200:     { resume }
 * 404:     not found or not public.
 */
export const getPublicResumeById = async (req, res) => {
  const { resumeId } = req.params;
  if (!isObjectId(resumeId)) throw notFound(RESUME_NOT_FOUND);

  const resume = await Resume.findOne({ public: true, _id: resumeId }).select("-userId -folderId -__v");
  if (!resume) throw notFound(RESUME_NOT_FOUND);

  return res.status(200).json({ resume });
};

/** Parses the optional `expectedUpdatedAt` (ISO date string); null when absent. */
const parseExpectedUpdatedAt = (value) => {
  if (value === undefined || value === null || value === "") return null;
  const date = typeof value === "string" ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) throw badRequest('Invalid value for "expectedUpdatedAt"');
  return date;
};

/** Uploads the photo to ImageKit and returns its URL. Throws an HttpError with a user-facing message. */
const uploadPhoto = async (file, removeBackground) => {
  const imageKit = getImageKit(); // throws 503 when photo uploads aren't configured
  const wantsBgRemoval = ["yes", "true"].includes(String(removeBackground).toLowerCase());
  try {
    const uploaded = await imageKit.files.upload({
      file: await toFile(file.buffer, file.originalname || "photo"),
      fileName: "resume.png",
      folder: "user-resumes",
      transformation: { pre: "w-300,h-300,fo-face,z-0.45" + (wantsBgRemoval ? ",e-bgremove" : "") },
    });
    return uploaded.url;
  } catch (error) {
    console.error("ImageKit upload failed:", error.message);
    throw new HttpError(502, isProduction() ? PHOTO_UNAVAILABLE : "Photo upload failed. Please try again.");
  }
};

/**
 * PUT /api/resumes/update — authenticated.
 * Saves changes to one of the user's resumes, optionally with a new photo.
 *
 * JSON body:  { resumeId, resumeData, expectedUpdatedAt? }
 * Multipart:  resumeId, resumeData (JSON string), expectedUpdatedAt (optional),
 *             image (file, optional), removeBackground ("yes" to remove the
 *             photo background)
 * Only known resume fields are applied (see buildResumeUpdate); others are ignored.
 *
 * Optimistic concurrency: when `expectedUpdatedAt` (the `updatedAt` the editor
 * loaded, as an ISO string) is sent and the stored resume has changed since,
 * nothing is saved and 409 is returned. Without it, the save always applies.
 *
 * Moving a resume between folders (resumeData containing only `folderId`)
 * does not change `updatedAt`, so "last edited" ordering stays meaningful.
 *
 * The text is saved first, then the photo. If the photo upload fails the text
 * is still saved and the response carries a `warning` instead of an error.
 *
 * 200:     { message, resume, warning? }  (resume includes `updatedAt`)
 * 400:     invalid data, folder or expectedUpdatedAt · 404: no such resume
 * 409:     the resume was changed elsewhere since `expectedUpdatedAt`
 * 413/415: photo too large / not an image
 */
export const updateResume = async (req, res) => {
  const { resumeId, resumeData, removeBackground } = req.body || {};
  if (!isObjectId(resumeId)) throw notFound(RESUME_NOT_FOUND);
  const expectedUpdatedAt = parseExpectedUpdatedAt(req.body?.expectedUpdatedAt);

  let data = resumeData;
  if (typeof resumeData === "string") {
    try {
      data = JSON.parse(resumeData);
    } catch {
      throw badRequest("resumeData is not valid JSON");
    }
  }

  const set = await buildResumeUpdate(data, req.userId);
  const owned = { userId: req.userId, _id: resumeId };
  // A pure folder move isn't an edit of the resume itself.
  const folderOnly = isPlainObject(data) && Object.keys(data).length === 1 && "folderId" in data;

  // 1. The text fields — conditional on the version the editor loaded, in the
  //    same atomic operation, so two tabs can't both pass the check.
  let resume = await Resume.findOneAndUpdate(
    expectedUpdatedAt ? { ...owned, updatedAt: expectedUpdatedAt } : owned,
    { $set: set },
    { new: true, runValidators: true, ...(folderOnly && { timestamps: false }) },
  );
  if (!resume) {
    if (expectedUpdatedAt && (await Resume.exists(owned))) throw new HttpError(409, EDIT_CONFLICT);
    throw notFound(RESUME_NOT_FOUND);
  }

  // 2. The photo. A failure here must not lose the text that was just saved.
  let warning;
  if (req.file) {
    try {
      const image = await uploadPhoto(req.file, removeBackground);
      resume =
        (await Resume.findOneAndUpdate(owned, { $set: { "personal_info.image": image } }, { new: true, runValidators: true })) ??
        resume;
    } catch (error) {
      if (!(error instanceof HttpError)) throw error;
      warning = `Your changes were saved, but the photo could not be uploaded: ${error.message}`;
    }
  }

  return res.status(200).json({ message: "Saved successfully", resume, ...(warning && { warning }) });
};
