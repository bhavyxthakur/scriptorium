/**
 * Safe links for the resume templates (src/templates/*).
 *
 * Resume content is typed by users and is also shown to anyone on a public
 * share link, so every link a template renders goes through `toHref`:
 *   - "linkedin.com/in/jane"       → "https://linkedin.com/in/jane"
 *   - "http://jane.dev"            → "http://jane.dev" (kept, not "https://http://…")
 *   - "mailto:…", "tel:…"          → kept
 *   - "javascript:…", "data:…" or any other scheme → undefined (rendered without a link)
 * Browsers ignore tabs, newlines and control characters inside a URL scheme, so
 * "java\tscript:" is still JavaScript; those characters are removed before checking.
 *
 * `displayLink` gives the short form shown on the resume ("linkedin.com/in/jane").
 */
const ALLOWED_SCHEMES = new Set(["http", "https", "mailto", "tel"]);

// Whitespace and ASCII control characters, which browsers strip from URLs.
// eslint-disable-next-line no-control-regex -- matching control characters is the point
const INVISIBLE = /[\u0000- \u007f]/g;

export const toHref = (value) => {
  if (typeof value !== "string") return undefined;
  const url = value.replace(INVISIBLE, "");
  if (!url) return undefined;

  // A scheme is letters/digits/+-. before the first ":" — but "jane.dev:8080"
  // (a dot before the colon) is a host with a port, not a scheme.
  const scheme = url.match(/^([a-z][a-z0-9+.-]*):/i)?.[1];
  if (!scheme || scheme.includes(".")) return `https://${url.replace(/^\/+/, "")}`;
  return ALLOWED_SCHEMES.has(scheme.toLowerCase()) ? url : undefined;
};

export const displayLink = (value) =>
  typeof value === "string" ? value.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "") : "";
