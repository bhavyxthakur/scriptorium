/**
 * normalizeResume — fills in defaults for any missing resume fields.
 *
 * Resumes from the API may omit sections (a brand-new resume, a PDF import that
 * found no projects, older records). Forms call `.map`/`.length` on every
 * section and templates read nested fields, so this guarantees arrays are
 * arrays, strings are strings and a template/colour/font is always chosen.
 * Other fields (e.g. `_id`, `public`, `folderId`) pass through unchanged.
 *
 * Applied to every resume fetched by ResumeBuilder, Enhancer and PublicResume.
 */
export const normalizeResume = (r) => ({
  ...r,
  title: r.title || "Untitled Resume",
  personal_info: r.personal_info || {},
  professional_summary: r.professional_summary || "",
  experience: r.experience || [],
  education: r.education || [],
  project: r.project || [],
  skills: r.skills || [],
  certification: r.certification || [],
  achievements: r.achievements || [],
  // A PDF import can store a link without a label; the form calls .trim() on both fields.
  links: (r.links || []).map((link) => ({ ...link, label: link.label || "", url: link.url || "" })),
  resume_type: r.resume_type === "fresher" ? "fresher" : "standard",
  template: r.template || "classic",
  accent_color: r.accent_color || "#7a1a28",
  font_family: r.font_family || "inter",
});

/**
 * formatMonth — the date text shown on resumes (used by every template).
 *
 * "2024-03" (what the builder's month inputs store) or an ISO date such as a
 * certification's "2024-03-01T00:00:00.000Z" → "Mar 2024". Anything else —
 * "2020", "Present", "Spring 2021" from a PDF import — is shown as typed,
 * never as "Invalid Date".
 */
export const formatMonth = (value) => {
  if (!value) return "";
  const text = String(value);
  const match = /^(\d{4})-(\d{2})/.exec(text);
  const month = match ? Number(match[2]) : 0;
  if (month < 1 || month > 12) return text;
  return new Date(Number(match[1]), month - 1).toLocaleDateString("en-US", { year: "numeric", month: "short" });
};

/** True for resumes made with the "Fresher / student" option. */
export const isFresher = (resume) => resume?.resume_type === "fresher";

/** Heading for the summary section: freshers write a career objective. */
export const summaryTitle = (resume) => (isFresher(resume) ? "Career Objective" : "Professional Summary");
