/**
 * newUid — a client-only id for a list entry (experience, education, project,
 * certification, link). The builder keys its lists by it and uses it to find
 * the entry an AI rewrite belongs to, even after entries were moved or removed.
 * It is never saved: the builder strips it from the payload (and the server
 * ignores unknown fields anyway). crypto.randomUUID needs a secure context, so
 * plain-http LAN previews fall back to a random string.
 */
export const newUid = () =>
  globalThis.crypto?.randomUUID?.() ?? `uid-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const MONTH_NAMES = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const pad2 = (n) => String(n).padStart(2, "0");
const monthOf = (year, month) => (Number(month) >= 1 && Number(month) <= 12 ? `${year}-${pad2(Number(month))}` : null);
// "Jan", "January", "Sept." → 1-based month number, or 0 when it isn't a month name.
const monthFromName = (word) => {
  const w = word.toLowerCase().replace(/\.$/, "");
  if (w.length < 3) return 0;
  if (w === "sept") return 9;
  return MONTH_NAMES.findIndex((name) => name.startsWith(w)) + 1;
};

/** End dates that mean "still here" (PDF imports and hand-typed text). */
export const PRESENT_PATTERN = /^(present|current|currently|now|ongoing|till date|to date|today)$/i;

/**
 * toMonthValue — best-effort conversion of a date to the "YYYY-MM" form the
 * builder's month inputs use:
 *   "2024-03", "2024-03-15", "2024-03-01T00:00:00.000Z" → "2024-03"
 *   "Jan 2020", "January 2020", "Sept. 2020"           → "2020-01" / "2020-09"
 *   "01/2020", "1-2020", "2020/01"                       → "2020-01"
 * Anything else ("2020", "Spring 2021", "Present") is returned as typed: a
 * year on its own has no month, and inventing "January" would print a wrong
 * date on the resume.
 */
export const toMonthValue = (value) => {
  if (value === null || value === undefined) return "";
  const text = String(value).trim();
  if (!text) return "";
  let m = /^(\d{4})-(\d{2})(?:$|-\d{2}(?:$|T))/.exec(text);
  if (m) return monthOf(m[1], m[2]) ?? text;
  m = /^([a-z]{3,}\.?),?\s+(\d{4})$/i.exec(text);
  if (m) {
    const month = monthFromName(m[1]);
    return month ? `${m[2]}-${pad2(month)}` : text;
  }
  m = /^(\d{1,2})\s*[/.-]\s*(\d{4})$/.exec(text);
  if (m) return monthOf(m[2], m[1]) ?? text;
  m = /^(\d{4})\s*[/.-]\s*(\d{1,2})$/.exec(text);
  if (m) return monthOf(m[1], m[2]) ?? text;
  return text;
};

/** True when `value` is already in the month inputs' "YYYY-MM" form. */
export const isMonthValue = (value) => typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);

// Give a list entry its client-only uid (kept if it already has one).
const withUid = (item) => (item?.uid ? item : { ...item, uid: newUid() });

/**
 * normalizeResume — fills in defaults for any missing resume fields.
 *
 * Resumes from the API may omit sections (a brand-new resume, a PDF import that
 * found no projects, older records). Forms call `.map`/`.length` on every
 * section and templates read nested fields, so this guarantees arrays are
 * arrays, strings are strings and a template/colour/font is always chosen.
 * Other fields (e.g. `_id`, `public`, `folderId`) pass through unchanged.
 *
 * It also tidies dates written by a PDF import or typed as free text (see
 * toMonthValue), turns a "Present" / "Current" end date into is_current, and
 * gives every list entry a client-only `uid` (see newUid).
 *
 * Applied to every resume fetched by ResumeBuilder, Enhancer and PublicResume.
 */
export const normalizeResume = (r) => ({
  ...r,
  title: r.title || "Untitled Resume",
  personal_info: r.personal_info || {},
  professional_summary: r.professional_summary || "",
  experience: (r.experience || []).map((item) => {
    const endText = String(item?.end_date ?? "").trim();
    const presentText = PRESENT_PATTERN.test(endText);
    return {
      ...withUid(item),
      start_date: toMonthValue(item?.start_date),
      end_date: presentText ? "" : toMonthValue(item?.end_date),
      is_current: item?.is_current === true || presentText,
    };
  }),
  education: (r.education || []).map((item) => ({ ...withUid(item), graduation_date: toMonthValue(item?.graduation_date) })),
  project: (r.project || []).map(withUid),
  skills: r.skills || [],
  certification: (r.certification || []).map((item) => ({ ...withUid(item), issue_date: toMonthValue(item?.issue_date) })),
  achievements: r.achievements || [],
  // A PDF import can store a link without a label; the form calls .trim() on both fields.
  links: (r.links || []).map((link) => ({ ...withUid(link), label: link.label || "", url: link.url || "" })),
  resume_type: r.resume_type === "fresher" ? "fresher" : "standard",
  template: r.template || "classic",
  accent_color: r.accent_color || "#7a1a28",
  font_family: r.font_family || "inter",
});

/**
 * stripClientFields — a copy of a list without the client-only `uid`s, for
 * sending to the API.
 */
export const stripClientFields = (list) =>
  Array.isArray(list) ? list.map((item) => (item && typeof item === "object" ? (({ uid: _uid, ...rest }) => rest)(item) : item)) : list;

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
