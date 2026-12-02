/**
 * AI controllers: text enhancement, resume import and resume analysis.
 *
 * Routes: routes/aiRoutes.js, mounted at /api/ai; all require authentication.
 * Every handler calls the Groq chat-completions API configured in
 * configs/ai.js — Groq, with the model from getModel() (GROQ_MODEL or auto-selected).
 *
 * Error convention (all handlers): invalid input → 400; AI not configured → 503;
 * the provider timing out → 504; the provider failing or returning unusable
 * output → 502 with a user-facing message (see aiErrorMessage in configs/ai.js;
 * configuration details are shown only outside production). Everything else
 * goes to the central error handler.
 *
 * File layout:
 *   1. Helpers            – parsing the model's JSON output
 *   2. Text enhancement   – enhanceProfessionalSummary, enhanceJobDescription
 *   3. Resume import      – uploadResume
 *   4. Analysis sanitiser – coercing model output into the client's shape
 *   5. Resume analysis    – analyzeResume (prompt building + request)
 */
import {
  AI_INVALID_RESULT,
  AI_TIMEOUT,
  aiErrorMessage,
  getAI,
  getModel,
  isProviderError,
  providerErrorBody,
} from "../configs/ai.js";
import Resume from "../models/Resume.js";
import { buildResumeUpdate, MAX_ITEMS, PERSONAL_FIELDS, SECTION_FIELDS } from "./resumeController.js";
import { badRequest, HttpError } from "../utils/httpError.js";
import { cleanString, isObjectId, isPlainObject } from "../utils/validate.js";

// ---------------------------------------------------------------------------
// 1. Helpers
// ---------------------------------------------------------------------------

// Parses JSON returned by the model, tolerating code fences and surrounding
// text by falling back to the outermost {...} block.
const parseModelJson = (content) => {
  if (typeof content !== "string" || !content.trim()) {
    throw new HttpError(502, "The AI returned an empty response. Please try again.");
  }

  try {
    return JSON.parse(content.trim());
  } catch {
    const start = content.indexOf("{");
    const end = content.lastIndexOf("}");

    if (start === -1 || end <= start) throw new HttpError(502, AI_INVALID_RESULT);

    try {
      return JSON.parse(content.slice(start, end + 1));
    } catch {
      throw new HttpError(502, AI_INVALID_RESULT);
    }
  }
};

// Provider errors become a 502 (504 for a timeout) with a user-facing message;
// the details are logged. Any other error (validation, not configured, …) is
// passed on unchanged.
const rethrowAiError = (error) => {
  if (!isProviderError(error)) throw error;
  const message = aiErrorMessage(error);
  console.error("[ai] Groq request failed:", error.status ?? "-", providerErrorBody(error).code ?? "-", error.message);
  throw new HttpError(message === AI_TIMEOUT ? 504 : 502, message);
};

// Required text input with a length cap (keeps prompts, cost and abuse bounded).
const requireText = (value, name, max) => {
  if (typeof value !== "string" || !value.trim()) throw badRequest(`"${name}" is required`);
  if (value.length > max) throw badRequest(`"${name}" is too long (maximum ${max} characters)`);
  return value;
};

// The model's reply text, or a 502 when there is none.
const replyText = (response) => {
  const text = response?.choices?.[0]?.message?.content;
  if (typeof text !== "string" || !text.trim()) {
    throw new HttpError(502, "The AI returned an empty response. Please try again.");
  }
  return text.trim();
};

/**
 * Asks the model for a JSON object and returns it parsed.
 *
 * In JSON mode Groq validates the output itself and answers 400
 * "json_validate_failed" when it isn't valid JSON, attaching the output as
 * `failed_generation`. That text is often still usable (e.g. JSON with a
 * sentence around it), so it is parsed before giving up.
 */
const requestJson = async (messages) => {
  try {
    const response = await getAI().chat.completions.create({
      model: await getModel(),
      messages,
      response_format: { type: "json_object" },
    });
    return parseModelJson(replyText(response));
  } catch (error) {
    const body = isProviderError(error) ? providerErrorBody(error) : {};
    if (body.code !== "json_validate_failed") throw error;
    if (typeof body.failed_generation === "string" && body.failed_generation.trim()) {
      return parseModelJson(body.failed_generation); // throws AI_INVALID_RESULT (502) when unusable
    }
    throw new HttpError(502, AI_INVALID_RESULT);
  }
};

// Appended to the enhancement prompts: rephrase only, never add facts.
const NO_INVENTION =
  " Never invent facts, numbers, metrics, employers or tools — only rephrase what is given.";

/**
 * Cleans an enhancement reply: models sometimes add a lead-in line
 * ("Here is the improved summary:") or wrap the text in quotes.
 */
export const cleanEnhancedText = (text) => {
  let result = String(text ?? "").trim();
  // A first line such as "Here is…:", "Here's…:", "Sure! Here is…:" followed by the text.
  const leadIn = /^(?:(?:sure|certainly|okay|ok)[!,.]?\s*)?here(?:'s|’s| is| are)\b[^\n]*:\s*\n+/i;
  if (leadIn.test(result)) result = result.replace(leadIn, "").trim();
  // One surrounding pair of matching quotes — but not `"Fast" and "reliable"`,
  // where the first and last quote belong to different quoted words.
  const quoted = /^(["“'‘])([\s\S]*)(["”'’])$/.exec(result);
  if (quoted) {
    const pairs = { '"': '"', "“": "”", "'": "'", "‘": "’" };
    const inner = quoted[2].trim();
    const doubleInside = /["“”]/.test(quoted[2]) && /["“]/.test(quoted[1]);
    if (pairs[quoted[1]] === quoted[3] && inner && !doubleInside) result = inner;
  }
  return result;
};

// ---------------------------------------------------------------------------
// 2. Text enhancement
// ---------------------------------------------------------------------------

/**
 * POST /api/ai/enhance-pro-sum — authenticated.
 * Rewrites a professional summary into 1-2 ATS-friendly sentences — or, for
 * a fresher resume, into a career objective for a student or recent graduate.
 *
 * Body:    { userContent, resumeType? }  (the current summary text; "fresher" or "standard")
 * 200:     { enhancedContent }  (plain text from the model)
 * 400:     userContent missing or longer than 5000 characters.
 */
export const enhanceProfessionalSummary = async (req, res) => {
  try {
    const userContent = requireText(req.body?.userContent, "userContent", 5000);
    const fresher = req.body?.resumeType === "fresher";

    const response = await getAI().chat.completions.create({
      model: await getModel(),
      messages: [
        {
          role: "system",
          content: fresher
            ? "You are an expert in resume writing for students and recent graduates. Rewrite the text as a career objective of 2 sentences: the role or field the candidate is aiming for, their education, and the skills or projects they bring. Do not invent work experience. Make it confident and ATS-friendly. Only return the text, with no options, quotes or anything else." +
              NO_INVENTION
            : "You are an expert in resume writing. Your task is to enhance the professional summary of a resume. The summary should be 1-2 sentences also highlighting key skills, experience, and career objectives. Make it compelling and ATS-friendly. Only return the text, with no options, quotes or anything else." +
              NO_INVENTION,
        },
        {
          role: "user",
          content: userContent,
        },
      ],
    });

    return res.status(200).json({ enhancedContent: cleanEnhancedText(replyText(response)) || replyText(response) });
  } catch (error) {
    rethrowAiError(error);
  }
};

/**
 * POST /api/ai/enhance-job-desc — authenticated.
 * Rewrites an experience description into 1-2 ATS-friendly sentences with
 * action verbs, keeping (never inventing) numbers and results.
 *
 * Body:    { userContent }  (the current description text)
 * 200:     { enhancedContent }  (plain text from the model)
 * 400:     userContent missing or longer than 5000 characters.
 */
export const enhanceJobDescription = async (req, res) => {
  try {
    const userContent = requireText(req.body?.userContent, "userContent", 5000);

    const response = await getAI().chat.completions.create({
      model: await getModel(),
      messages: [
        {
          role: "system",
          content:
            "You are an expert in resume writing. Your task is to enhance the job description of a resume. The job description should be only 1-2 sentences also highlighting key responsibilities and achievements. Use action verbs, and keep any numbers and results the text already gives. Make it ATS-friendly. Only return the text, with no options, quotes or anything else." +
            NO_INVENTION,
        },
        {
          role: "user",
          content: userContent,
        },
      ],
    });

    return res.status(200).json({ enhancedContent: cleanEnhancedText(replyText(response)) || replyText(response) });
  } catch (error) {
    rethrowAiError(error);
  }
};

// ---------------------------------------------------------------------------
// 3. Resume import
// ---------------------------------------------------------------------------

// Text from whatever the model returned: strings as-is, numbers as text, a list
// (e.g. a description given as bullet points) as one line per item — joined
// with spaces/commas instead for single-line fields such as a name or location.
// Anything else (objects, booleans) is junk and becomes "".
const MULTILINE_FIELDS = new Set(["description", "professional_summary"]);
const looseText = (value, field = "description") => {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (Array.isArray(value)) {
    const separator = MULTILINE_FIELDS.has(field) ? "\n" : field === "full_name" ? " " : ", ";
    return value.map((item) => looseText(item, field)).filter(Boolean).join(separator);
  }
  return "";
};

// Keys whose values describe a group of skills rather than being skills.
const SKILL_GROUP_KEYS = new Set(["category", "group", "type", "level", "proficiency", "title", "heading"]);

// A flat list of skills from a string ("Java, Python"), a list, a list of
// objects ({ name: "React" }) or a map of groups ({ "Languages": ["Java"] }).
const skillList = (value, depth = 0) => {
  if (depth > 4) return [];
  if (typeof value === "string") return value.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
  if (typeof value === "number" && Number.isFinite(value)) return [String(value)];
  if (Array.isArray(value)) return value.flatMap((item) => skillList(item, depth + 1));
  if (isPlainObject(value)) {
    return Object.entries(value)
      .filter(([key, v]) => !(SKILL_GROUP_KEYS.has(key.toLowerCase()) && typeof v === "string"))
      .flatMap(([, v]) => skillList(v, depth + 1));
  }
  return [];
};

// One line per achievement; an object item ({ title, description }) becomes one line.
const achievementList = (value, depth = 0) => {
  if (depth > 4) return [];
  if (typeof value === "string") return value.split("\n").map((s) => s.trim()).filter(Boolean);
  if (Array.isArray(value)) {
    return value.flatMap((item) =>
      isPlainObject(item)
        ? [Object.values(item).map((v) => looseText(v, "achievement")).filter(Boolean).join(" — ")]
        : achievementList(item, depth + 1),
    );
  }
  if (typeof value === "number" && Number.isFinite(value)) return [String(value)];
  if (isPlainObject(value)) return achievementList(Object.values(value), depth + 1);
  return [];
};

// Entries of a list section, keeping only known fields in the types the
// sanitiser expects. Entries that aren't objects or end up empty are dropped.
const sectionList = (value, section) => {
  const items = Array.isArray(value) ? value : isPlainObject(value) ? [value] : [];
  const entries = [];
  for (const item of items) {
    if (!isPlainObject(item)) continue;
    const entry = {};
    for (const [field, type] of Object.entries(SECTION_FIELDS[section])) {
      const raw = item[field];
      if (raw == null) continue;
      if (type === "boolean") {
        entry[field] = raw === true || (typeof raw === "string" && /^(true|yes)$/i.test(raw.trim()));
      } else {
        const text = looseText(raw, field);
        // Dates the sanitiser can't parse are dropped rather than failing the import.
        if (text && (type !== "date" || !Number.isNaN(Date.parse(text)))) entry[field] = text;
      }
    }
    if (Object.values(entry).some((v) => typeof v === "string")) entries.push(entry);
  }
  return entries;
};

// A readable label for a link the model gave without one ("github.com/jane" → "github.com").
const linkLabel = (url) => {
  try {
    return new URL(/^[a-z][a-z0-9+.-]*:/i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, "") || "Link";
  } catch {
    return "Link";
  }
};

/**
 * Coerces the model's import JSON into resume content that buildResumeUpdate
 * accepts: text fields given as lists are joined line by line, grouped or
 * comma-separated skills are flattened, list caps are respected, and junk
 * values (objects where text belongs, unparseable dates, null entries) are
 * dropped instead of failing the whole import. Only content sections are
 * returned — never design, visibility, folder or ownership fields.
 */
export const coerceImportedResume = (raw) => {
  const data = isPlainObject(raw) ? raw : {};
  const content = {};

  if (data.professional_summary != null) content.professional_summary = looseText(data.professional_summary, "professional_summary");
  if (data.skills != null) content.skills = skillList(data.skills);
  if (data.achievements != null) content.achievements = achievementList(data.achievements).slice(0, MAX_ITEMS.achievements);

  if (isPlainObject(data.personal_info)) {
    // The photo can't come from a text import.
    content.personal_info = Object.fromEntries(
      PERSONAL_FIELDS.filter((field) => field !== "image" && data.personal_info[field] != null).map((field) => [
        field,
        looseText(data.personal_info[field], field),
      ]),
    );
  }

  for (const section of ["experience", "project", "education", "certification"]) {
    if (data[section] != null) content[section] = sectionList(data[section], section);
  }

  if (data.links != null) {
    const links = Array.isArray(data.links) ? data.links : [data.links];
    content.links = sectionList(
      links.map((link) => (typeof link === "string" ? { url: link } : link)),
      "links",
    )
      .filter((link) => link.url)
      .map((link) => ({ label: link.label || linkLabel(link.url), url: link.url }))
      .slice(0, MAX_ITEMS.links);
  }

  return content;
};

// "personal_info.full_name" → { personal_info: { full_name } }, so a `$set`
// object from buildResumeUpdate can be used to create a document.
const expandPaths = (set) => {
  const doc = {};
  for (const [path, value] of Object.entries(set)) {
    const keys = path.split(".");
    let target = doc;
    for (const key of keys.slice(0, -1)) target = target[key] ??= {};
    target[keys.at(-1)] = value;
  }
  return doc;
};

// The shape the import prompt asks for: a plain example, so the model copies
// field names and value types (all text except is_current).
const IMPORT_EXAMPLE = {
  professional_summary: "The summary or objective, as written",
  skills: ["JavaScript", "React", "SQL"],
  achievements: ["Winner, National Hackathon 2024"],
  links: [{ label: "Portfolio", url: "https://example.com" }],
  personal_info: {
    full_name: "",
    profession: "",
    email: "",
    phone: "",
    location: "",
    linkedin: "",
    github: "",
    website: "",
  },
  experience: [
    {
      company: "",
      position: "",
      start_date: "2022-01",
      end_date: "2023-06",
      description: "First bullet point\nSecond bullet point",
      is_current: false,
    },
  ],
  project: [{ name: "", type: "", description: "", link: "" }],
  education: [{ institution: "", degree: "", field: "", graduation_date: "2024-06", gpa: "" }],
  certification: [{ certificate_name: "", issuer: "", issue_date: "2024-03-15", credential_url: "", description: "" }],
};

/**
 * POST /api/ai/upload-resume — authenticated.
 * Creates a new resume from the plain text of an existing one (the client
 * extracts the text from a PDF); the model maps it onto the Resume schema.
 *
 * Body:    { resumeText, title? }  (resumeText up to 50 000 characters)
 * 201:     { resumeId }  (id of the newly created resume)
 * 400:     resumeText missing/too long · 502: the model's output was unusable.
 *
 * Only content sections are taken from the model — never design, visibility
 * or ownership fields — and they pass the same sanitiser as a normal save.
 * The resume is created with its content in a single write, so a failure can
 * never leave an empty "Imported Resume" behind.
 */
export const uploadResume = async (req, res) => {
  try {
    const resumeText = requireText(req.body?.resumeText, "resumeText", 50000);
    const title = cleanString(req.body?.title).slice(0, 120) || "Imported Resume";
    const userId = req.userId;

    const systemPrompt =
      "You are an expert at extracting structured data from resumes. Reply with a single JSON object only: no markdown, no code fences, no extra text.";

    const userPrompt = `Extract the data from the resume below into a JSON object with exactly these keys. This example shows the expected shape and value types:
${JSON.stringify(IMPORT_EXAMPLE, null, 2)}

Rules:
- Copy facts exactly as written in the resume. Never invent anything; use "" or [] for anything the resume doesn't contain.
- Every value is a string, except the lists and "is_current" (true only for a current role).
- "skills" is a flat list of individual skills (no categories). "achievements" lists awards, achievements and activities, one per item.
- A "description" is one string; put each bullet point on its own line (separated by "\n").
- Dates: start_date, end_date and graduation_date as "YYYY-MM" when the month is known, otherwise as written; issue_date as "YYYY-MM-DD".
- "links" holds other links only (portfolio, LeetCode, Behance, …); LinkedIn, GitHub and a personal website go in personal_info.

RESUME:
${resumeText}`;

    const parsedData = await requestJson([
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ]);
    if (!isPlainObject(parsedData)) throw new HttpError(502, AI_INVALID_RESULT);

    let update;
    try {
      update = await buildResumeUpdate(coerceImportedResume(parsedData), userId);
    } catch (error) {
      if (error instanceof HttpError) {
        throw new HttpError(502, "The AI returned data that couldn't be imported. Please try again.");
      }
      throw error;
    }

    const newResume = await Resume.create({ ...expandPaths(update), userId, title });

    return res.status(201).json({ resumeId: newResume._id });
  } catch (error) {
    rethrowAiError(error);
  }
};

// ---------------------------------------------------------------------------
// 4. Analysis sanitiser
//
// The model's JSON is untrusted: fields may be missing, mistyped, out of range,
// duplicated or use slightly different section names. These helpers coerce it
// into exactly the shape the client renders, so the UI never has to defend
// against malformed AI output.
// ---------------------------------------------------------------------------

// Sections that can receive a score (names match the prompt in analyzeResume).
const SECTION_SCORE_KEYS = [
  "personal_info",
  "summary",
  "experience",
  "projects",
  "education",
  "skills",
  "certification",
];

// Common alternative names the model uses, mapped to the canonical keys above.
const SECTION_SCORE_ALIASES = {
  professional_summary: "summary",
  project: "projects",
  certifications: "certification",
  personal_information: "personal_info",
};

// Sections the model may suggest rewrites for (these are Resume schema field
// names, so a rewrite can be applied straight to the resume).
const REWRITE_SECTIONS = ["professional_summary", "experience", "project"];

const REWRITE_ALIASES = {
  summary: "professional_summary",
  projects: "project",
  experiences: "experience",
};

// Rounds a number, or the leading number of a string ("85", "85/100", "85%"),
// into [min, max]; null if there is no number.
const clampInt = (value, min, max) => {
  let num = null;
  if (typeof value === "number") num = value;
  else if (typeof value === "string") {
    const match = /^\s*(-?\d+(?:\.\d+)?)/.exec(value);
    num = match ? Number(match[1]) : null;
  }
  if (num === null || !Number.isFinite(num)) return null;
  return Math.min(max, Math.max(min, Math.round(num)));
};

// Coerces a value to trimmed text; arrays are joined line by line, anything else is "".
const toText = (value) => {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value);
  if (Array.isArray(value)) {
    return value.map(toText).filter(Boolean).join("\n");
  }
  return "";
};

// Returns up to `max` non-empty strings, de-duplicated case-insensitively.
const toTextArray = (value, max) => {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const result = [];
  for (const item of value) {
    const text = toText(item);
    const key = text.toLowerCase();
    if (!text || seen.has(key)) continue;
    seen.add(key);
    result.push(text);
    if (result.length >= max) break;
  }
  return result;
};

// Normalises a section name ("Work Experience" -> "work_experience"), resolves
// aliases, and returns it only if it is in `allowed`; otherwise null.
const normalizeKey = (value, allowed, aliases) => {
  const key = toText(value).toLowerCase().replace(/[\s-]+/g, "_");
  const mapped = aliases[key] || key;
  return allowed.includes(mapped) ? mapped : null;
};

/**
 * Coerces the raw model output into the exact analysis shape the client expects.
 *
 * - Scores are clamped integers 0-100 ("85/100" and "85%" count as 85). A
 *   missing overall score is the average of the section scores (0 if there
 *   are none); job_match is null unless a job description was supplied.
 * - strengths / weaknesses (max 5) and missing_keywords (max 12) are
 *   de-duplicated string lists.
 * - section_scores (a list of { section, score, comment }, or an object map
 *   { experience: 80 } / { experience: { score, comment } }) keep only known
 *   sections, first occurrence wins.
 * - rewrites are kept only if they target the summary or an existing
 *   experience/project index, actually change the text, and are not
 *   duplicates. `original` is taken from the stored resume, never from the
 *   model, and each rewrite gets a stable id "<section>-<index|x>".
 *
 * @param {object} raw               parsed model JSON
 * @param {object} resume            the lean Resume document that was analysed
 * @param {boolean} hasJobDescription whether a job description was supplied
 * @returns {{score, job_match, verdict, strengths, weaknesses,
 *            missing_keywords, section_scores, rewrites}}
 */
export const sanitizeAnalysis = (raw, resume, hasJobDescription) => {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};

  const sectionScores = [];
  const seenSections = new Set();
  const rawSectionScores = Array.isArray(data.section_scores)
    ? data.section_scores
    : isPlainObject(data.section_scores)
      ? Object.entries(data.section_scores).map(([section, value]) =>
          isPlainObject(value) ? { ...value, section } : { section, score: value },
        )
      : [];

  for (const item of rawSectionScores) {
    if (!item || typeof item !== "object") continue;
    const section = normalizeKey(
      item.section,
      SECTION_SCORE_KEYS,
      SECTION_SCORE_ALIASES
    );
    if (!section || seenSections.has(section)) continue;
    seenSections.add(section);
    sectionScores.push({
      section,
      score: clampInt(item.score, 0, 100) ?? 0,
      comment: toText(item.comment),
    });
  }

  const rewrites = [];
  const seenRewrites = new Set();
  const rawRewrites = Array.isArray(data.rewrites) ? data.rewrites : [];

  for (const item of rawRewrites) {
    if (!item || typeof item !== "object") continue;
    const section = normalizeKey(item.section, REWRITE_SECTIONS, REWRITE_ALIASES);
    if (!section) continue;

    let index = null;
    let original = "";

    if (section === "professional_summary") {
      original = resume.professional_summary || "";
    } else {
      const list = Array.isArray(resume[section]) ? resume[section] : [];
      if (item.index === null || item.index === "") continue;
      const num = Number(item.index);
      if (!Number.isInteger(num) || num < 0 || num >= list.length) continue;
      index = num;
      original = list[num]?.description || "";
    }

    const improved = toText(item.improved);
    if (!improved || improved === original.trim()) continue;

    const id = `${section}-${index ?? "x"}`;
    if (seenRewrites.has(id)) continue;
    seenRewrites.add(id);

    rewrites.push({
      id,
      section,
      index,
      original,
      improved,
      reason: toText(item.reason),
    });
  }

  const averageSectionScore = sectionScores.length
    ? Math.round(sectionScores.reduce((sum, item) => sum + item.score, 0) / sectionScores.length)
    : 0;

  return {
    score: clampInt(data.score ?? data.overall_score, 0, 100) ?? averageSectionScore,
    job_match: hasJobDescription ? clampInt(data.job_match, 0, 100) : null,
    verdict: toText(data.verdict),
    strengths: toTextArray(data.strengths, 5),
    weaknesses: toTextArray(data.weaknesses, 5),
    missing_keywords: toTextArray(data.missing_keywords, 12),
    section_scores: sectionScores,
    rewrites,
  };
};

// ---------------------------------------------------------------------------
// 5. Resume analysis
// ---------------------------------------------------------------------------

/**
 * POST /api/ai/analyze — authenticated.
 * Scores one of the user's resumes and suggests rewrites, optionally against
 * a job description (which also produces a job_match score).
 *
 * Body:    { resumeId, jobDescription? }
 * 200:     { analysis }  (shape documented on sanitizeAnalysis)
 * 400:     resumeId missing, or the model's output could not be parsed.
 * 404:     invalid id, or no such resume owned by the user.
 */
export const analyzeResume = async (req, res) => {
  try {
    const userId = req.userId;
    const { resumeId, jobDescription } = req.body || {};

    if (!resumeId) {
      return res.status(400).json({ message: "Missing required fields" });
    }

    if (!isObjectId(resumeId)) {
      return res.status(404).json({ message: "Resume not found" });
    }

    const resume = await Resume.findOne({ userId, _id: resumeId }).lean();

    if (!resume) {
      return res.status(404).json({ message: "Resume not found" });
    }

    const jd = typeof jobDescription === "string" ? jobDescription.trim() : "";
    if (jd.length > 20000) throw badRequest("The job description is too long (maximum 20000 characters)");
    const hasJobDescription = jd.length > 0;

    // Build a compact view of the resume for the prompt: the photo URL is left
    // out, and experience/project items carry their array `index` so the
    // model's rewrites can be matched back to the right item.
    const { image, ...personalInfo } = resume.personal_info || {};

    const resumeContent = {
      personal_info: personalInfo,
      professional_summary: resume.professional_summary || "",
      experience: (resume.experience || []).map((exp, index) => ({
        index,
        company: exp.company || "",
        position: exp.position || "",
        start_date: exp.start_date || "",
        end_date: exp.is_current ? "Present" : exp.end_date || "",
        description: exp.description || "",
      })),
      project: (resume.project || []).map((proj, index) => ({
        index,
        name: proj.name || "",
        type: proj.type || "",
        description: proj.description || "",
      })),
      education: (resume.education || []).map((edu) => ({
        institution: edu.institution || "",
        degree: edu.degree || "",
        field: edu.field || "",
        graduation_date: edu.graduation_date || "",
        gpa: edu.gpa || "",
      })),
      skills: resume.skills || [],
      achievements: resume.achievements || [],
      certification: (resume.certification || []).map((cert) => ({
        certificate_name: cert.certificate_name || "",
        issuer: cert.issuer || "",
        issue_date: cert.issue_date
          ? new Date(cert.issue_date).toISOString().slice(0, 10)
          : "",
        description: cert.description || "",
      })),
    };

    // Prompt building: the JSON shape requested below must stay in sync with
    // sanitizeAnalysis and the section/rewrite key lists above.
    const systemPrompt = `You are a senior technical recruiter and resume coach with 15+ years of experience screening candidates and tuning resumes for applicant tracking systems (ATS).
Give an honest, specific, actionable critique. Do not flatter. Reference concrete content from the resume. Never invent facts, employers, numbers, tools or skills the candidate did not mention; when suggesting quantification, only use metrics that are plausible from the text.
Respond ONLY with a single JSON object: no markdown, no code fences, no extra text.`;

    const fresher = resume.resume_type === "fresher";
    const keywordSource = hasJobDescription
      ? "from the job description that are missing from the resume"
      : "typical for the candidate's profession that are absent from the resume";

    const userPrompt = `Analyze this resume${
      hasJobDescription ? " against the job description below" : ""
    }.${
      fresher
        ? `
The candidate is a FRESHER (a student or recent graduate). Judge them on education, projects, internships, skills, certifications and achievements; do not penalise limited work experience, and treat "professional_summary" as a career objective.`
        : ""
    }

Return JSON with exactly this shape:
{
  "score": integer 0-100 (overall resume quality),
  "job_match": ${
    hasJobDescription
      ? "integer 0-100 (how well the resume matches the job description)"
      : "null"
  },
  "verdict": "1-2 sentence overall assessment",
  "strengths": ["up to 5 specific strengths"],
  "weaknesses": ["up to 5 specific weaknesses"],
  "missing_keywords": ["up to 12 keywords ${keywordSource}"],
  "section_scores": [
    { "section": "personal_info" | "summary" | "experience" | "projects" | "education" | "skills" | "certification", "score": integer 0-100, "comment": "short specific comment" }
  ],
  "rewrites": [
    { "section": "professional_summary" | "experience" | "project", "index": null for professional_summary, otherwise the "index" of the experience/project item, "improved": "rewritten text", "reason": "why this is better" }
  ]
}

Rewrite rules:
- Only rewrite the professional_summary or the "description" of an experience/project item, using the exact "index" values provided.
- Only suggest rewrites that materially improve the resume (weak verbs, vague impact, missing keywords). If the professional summary is empty, write one from the resume content.
- Improved text must be ATS-friendly, lead with strong action verbs, and be quantified where plausible without inventing facts${
      hasJobDescription
        ? ", naturally using relevant job description keywords the candidate genuinely has"
        : ""
    }.
- For experience/project descriptions keep the user's format (bullet points separated by newlines are fine).

RESUME:
${JSON.stringify(resumeContent, null, 2)}
${hasJobDescription ? `\nJOB DESCRIPTION:\n${jd}\n` : ""}`;

    const parsed = await requestJson([
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ]);

    const analysis = sanitizeAnalysis(parsed, resume, hasJobDescription);

    return res.status(200).json({ analysis });
  } catch (error) {
    rethrowAiError(error);
  }
};
