/**
 * AI controllers: text enhancement, resume import and resume analysis.
 *
 * Routes: routes/aiRoutes.js, mounted at /api/ai; all require authentication.
 * Every handler calls the Groq chat-completions API configured in
 * configs/ai.js — Groq, with the model from getModel() (GROQ_MODEL or auto-selected).
 *
 * Error convention (all handlers): invalid input → 400; AI not configured → 503;
 * the provider failing or returning unusable output → 502 with a message that
 * says what to fix (see aiErrorMessage in configs/ai.js). Everything else goes
 * to the central error handler.
 *
 * File layout:
 *   1. Helpers            – parsing the model's JSON output
 *   2. Text enhancement   – enhanceProfessionalSummary, enhanceJobDescription
 *   3. Resume import      – uploadResume
 *   4. Analysis sanitiser – coercing model output into the client's shape
 *   5. Resume analysis    – analyzeResume (prompt building + request)
 */
import { aiErrorMessage, getAI, getModel, isProviderError } from "../configs/ai.js";
import Resume from "../models/Resume.js";
import { buildResumeUpdate } from "./resumeController.js";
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

    if (start === -1 || end <= start) {
      throw new HttpError(502, "The AI returned an invalid response. Please try again.");
    }

    try {
      return JSON.parse(content.slice(start, end + 1));
    } catch {
      throw new HttpError(502, "The AI returned an invalid response. Please try again.");
    }
  }
};

// Provider errors become a 502 whose message explains what to fix; any other
// error (validation, not configured, …) is passed on unchanged.
const rethrowAiError = (error) => {
  if (isProviderError(error)) throw new HttpError(502, aiErrorMessage(error));
  throw error;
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
            ? "You are an expert in resume writing for students and recent graduates. Rewrite the text as a career objective of 2 sentences: the role or field the candidate is aiming for, their education, and the skills or projects they bring. Do not invent work experience. Make it confident and ATS-friendly. Only return the text, with no options or anything else."
            : "You are an expert in resume writing. Your task is to enhance the professional summary of a resume. The summary should be 1-2 sentences also highlighting key skills, experience, and career objectives. Make it compelling and ATS-friendly. and only return text no options or anything else.",
        },
        {
          role: "user",
          content: userContent,
        },
      ],
    });

    return res.status(200).json({ enhancedContent: replyText(response) });
  } catch (error) {
    rethrowAiError(error);
  }
};

/**
 * POST /api/ai/enhance-job-desc — authenticated.
 * Rewrites an experience description into 1-2 ATS-friendly sentences with
 * action verbs and quantified results.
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
            "You are an expert in resume writing. Your task is to enhance the job description of a resume. The job description should be only 1-2 sentences also highlighting key responsibilities and achievements. Use action verbs and quantifiable results where possible. Make it ATS-friendly. and only return text no options or anything else.",
        },
        {
          role: "user",
          content: userContent,
        },
      ],
    });

    return res.status(200).json({ enhancedContent: replyText(response) });
  } catch (error) {
    rethrowAiError(error);
  }
};

// ---------------------------------------------------------------------------
// 3. Resume import
// ---------------------------------------------------------------------------

const CONTENT_FIELDS = ["professional_summary", "skills", "achievements", "links", "personal_info", "experience", "project", "education", "certification"];

// Coerce the model's loose JSON (numbers, "true"/"false" strings) into the types the sanitiser expects.
// Models often use null for an empty list entry, so those are dropped.
const lenient = (value, key) => {
  if (Array.isArray(value)) return value.filter((item) => item != null).map((item) => lenient(item));
  if (isPlainObject(value)) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, lenient(v, k)]));
  if (key === "is_current") return value === true || value === "true";
  if (typeof value === "number") return String(value);
  return value;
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
 */
export const uploadResume = async (req, res) => {
  try {
    const resumeText = requireText(req.body?.resumeText, "resumeText", 50000);
    const title = cleanString(req.body?.title).slice(0, 120) || "Imported Resume";
    const userId = req.userId;

    // Prompt building: ask for JSON that mirrors the Resume schema (models/Resume.js).
    const systemPrompt =
      "You are an expert AI agent to extract date from resume.";

    const userPrompt = `extract data from this resume ${resumeText} Provide data in the following JSON format with no additional text before or after: 
      {
        professional_summary: { type: String, default: "" },
        skills: [{ type: String }],
        achievements: [{ type: String, description: "awards, achievements, activities — one per item" }],
        links: [{ label: { type: String }, url: { type: String, description: "other links, e.g. portfolio, LeetCode, Behance" } }],
        personal_info: {
          image: { type: String, default: "" },
          full_name: { type: String, default: "" },
          profession: { type: String, default: "" },
          email: { type: String, default: "" },
          phone: { type: String, default: "" },
          location: { type: String, default: "" },
          linkedin: { type: String, default: "" },
          github: { type: String, default: "" },
          website: { type: String, default: "" },
        },
        experience: [
          {
            company: { type: String },
            position: { type: String },
            start_date: { type: String },
            end_date: { type: String },
            description: { type: String },
            is_current: { type: Boolean },
          },
        ],
        project: [
          {
            name: { type: String },
            type: { type: String },
            description: { type: String },
            link: { type: String },
          },
        ],
        education: [
          {
            institution: { type: String },
            degree: { type: String },
            field: { type: String },
            graduation_date: { type: String },
            gpa: { type: String },
          },
        ],
        certification: [
          {
            certificate_name: { type: String },
            issuer: { type: String },
            issue_date: { type: String, format: "YYYY-MM-DD" },
            credential_url: { type: String },
            description: { type: String },
          },
        ],
      }
    `;

    const response = await getAI().chat.completions.create({
      model: await getModel(),
      messages: [
        {
          role: "system",
          content: systemPrompt,
        },
        {
          role: "user",
          content: userPrompt,
        },
      ],
      response_format: { type: "json_object" },
    });

    const parsedData = parseModelJson(replyText(response));
    if (!isPlainObject(parsedData)) {
      throw new HttpError(502, "The AI returned an invalid response. Please try again.");
    }

    // Keep only the content sections, in a lenient shape (models often return numbers for GPAs etc.).
    const content = {};
    for (const key of CONTENT_FIELDS) {
      // Models use null for sections the resume doesn't have; skip them instead of failing the import.
      if (parsedData[key] != null) content[key] = lenient(parsedData[key]);
    }
    // "Java, Python" instead of ["Java", "Python"].
    for (const key of ["skills", "achievements"]) {
      if (typeof content[key] === "string") content[key] = content[key].split(key === "skills" ? /[,\n]/ : /\n/);
    }

    // Drop certification dates the model returned in an unparseable format.
    if (Array.isArray(content.certification)) {
      content.certification = content.certification.map((cert) => {
        if (isPlainObject(cert) && cert.issue_date && Number.isNaN(Date.parse(cert.issue_date))) {
          const { issue_date: _invalidDate, ...rest } = cert;
          return rest;
        }
        return cert;
      });
    }

    let update;
    try {
      update = await buildResumeUpdate(content, userId);
    } catch (error) {
      if (error instanceof HttpError) {
        throw new HttpError(502, "The AI returned data that couldn't be imported. Please try again.");
      }
      throw error;
    }

    const newResume = await Resume.create({ userId, title });
    await Resume.updateOne({ _id: newResume._id }, { $set: update }, { runValidators: true });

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

// Rounds a numeric value (or numeric string) into [min, max]; null if not a number.
const clampInt = (value, min, max) => {
  const num = Number(value);
  if (value === null || value === "" || typeof value === "boolean") return null;
  if (!Number.isFinite(num)) return null;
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
 * - Scores are clamped integers 0-100 (0 when missing); job_match is null
 *   unless a job description was supplied.
 * - strengths / weaknesses (max 5) and missing_keywords (max 12) are
 *   de-duplicated string lists.
 * - section_scores keep only known sections, first occurrence wins.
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
const sanitizeAnalysis = (raw, resume, hasJobDescription) => {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};

  const sectionScores = [];
  const seenSections = new Set();
  const rawSectionScores = Array.isArray(data.section_scores)
    ? data.section_scores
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

  return {
    score: clampInt(data.score, 0, 100) ?? 0,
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

    const response = await getAI().chat.completions.create({
      model: await getModel(),
      messages: [
        {
          role: "system",
          content: systemPrompt,
        },
        {
          role: "user",
          content: userPrompt,
        },
      ],
      response_format: { type: "json_object" },
    });

    // Parse and sanitise the model output.
    const content = response.choices?.[0]?.message?.content;
    const parsed = parseModelJson(content);

    const analysis = sanitizeAnalysis(parsed, resume, hasJobDescription);

    return res.status(200).json({ analysis });
  } catch (error) {
    rethrowAiError(error);
  }
};
