/**
 * Project identity (name, tagline, author, copyright year).
 *
 * Read by the Logo, the landing-page Footer and the pages that set their own
 * document title (ResumeBuilder, PublicResume). index.html carries a static
 * copy of DEFAULT_TITLE for the very first paint.
 */
export const BRAND = {
  name: "Scriptorium",
  tagline: "AI Resume Builder",
  author: "Bhavya Thakur",
  year: new Date().getFullYear(),
};

// Tab title restored when a page that customised it unmounts.
export const DEFAULT_TITLE = `${BRAND.name} — ${BRAND.tagline}`;
