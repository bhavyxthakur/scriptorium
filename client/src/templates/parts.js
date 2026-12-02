/**
 * Shared helpers for the resume templates: pure functions only (no JSX), so
 * unit tests can import them in Node. The shared building blocks made from
 * them (bullets, certification lines, the contact line…) are in blocks.jsx.
 *
 * Every link goes through toHref (configs/links.js), so user-written links can
 * never run script, and a template only decides how things look.
 */
import { Github, Globe, Link2, Linkedin, Mail, MapPin, Phone } from "lucide-react";
import { displayLink, toHref } from "../configs/links.js";
import { formatMonth, isFresher } from "../configs/resume.js";

const trim = (value) => (typeof value === "string" ? value.trim() : "");

/**
 * The contact line, in display order: email, phone, location, LinkedIn,
 * GitHub, website, then the extra links added in the builder.
 * Each item is { key, icon, text, href? } — items without `href` are plain text.
 * Profiles appear as clickable names ("LinkedIn"), extra links by their label.
 */
export const contactItems = (data) => {
  const p = data.personal_info || {};
  const profile = (key, icon, value, label) => trim(value) && { key, icon, text: label, href: toHref(trim(value)) };
  const email = trim(p.email);
  return [
    email && { key: "email", icon: Mail, text: email, href: toHref(`mailto:${email}`) },
    trim(p.phone) && { key: "phone", icon: Phone, text: trim(p.phone) },
    trim(p.location) && { key: "location", icon: MapPin, text: trim(p.location) },
    profile("linkedin", Linkedin, p.linkedin, "LinkedIn"),
    profile("github", Github, p.github, "GitHub"),
    profile("website", Globe, p.website, "Website"),
    ...(data.links || [])
      .filter((link) => trim(link.url))
      .map((link, i) => ({ key: `link-${i}`, icon: Link2, text: trim(link.label) || displayLink(link.url), href: toHref(trim(link.url)) })),
  ].filter(Boolean);
};

/** Links that open in a new tab: web pages, not mailto:/tel: (those hand off to an app). */
export const opensInNewTab = (href) => Boolean(href) && /^https?:/i.test(href);

/** "Mar 2022 – Present", "Mar 2022 – Jan 2024", or just one side if the other is empty. */
export const dateRange = (start, end, isCurrent) => {
  const to = isCurrent ? "Present" : formatMonth(end);
  return [formatMonth(start), to].filter(Boolean).join(" – ");
};

// Bullet characters people paste in front of lines ("• Built…", "- Led…").
// A hyphen or asterisk only counts when a space (or nothing) follows, so "-40% build time" keeps its sign.
const MARKER = /^(?:[•▪●◦‣–—]\s*|[-*](?:\s+|$))/;

/** A description split into its non-empty lines, without pasted bullet markers (templates show each line as a bullet). */
export const lines = (text) =>
  (typeof text === "string" ? text : "")
    .split("\n")
    .map((l) => l.trim().replace(MARKER, "").trim())
    .filter(Boolean);

/** "B.Tech in Computer Science" from degree + field. */
export const degreeText = (edu) => [trim(edu.degree), trim(edu.field)].filter(Boolean).join(" in ");

/** Non-blank strings of a list (achievements, skills), trimmed. */
export const textItems = (list) => (Array.isArray(list) ? list.map(trim).filter(Boolean) : []);

/**
 * The entries of a section that have something to show (a half-filled form
 * row with every field blank is skipped, so no empty heading or row appears).
 */
export const entries = (list) =>
  Array.isArray(list)
    ? list.filter(
        (item) =>
          item &&
          Object.entries(item).some(([key, value]) => key !== "_id" && (typeof value === "string" ? value.trim() : value instanceof Date)),
      )
    : [];

/**
 * Section order for a template. Fresher resumes lead with education and
 * projects, so those keys move to just before "experience" (internships);
 * other resumes keep the template's own order. Unknown keys stay in place.
 */
export const sectionOrder = (data, order) => {
  if (!isFresher(data)) return order;
  const lead = ["education", "project"].filter((key) => order.includes(key));
  const rest = order.filter((key) => !lead.includes(key));
  const at = rest.indexOf("experience");
  if (at < 0) return order;
  return [...rest.slice(0, at), ...lead, ...rest.slice(at)];
};

/* ───────────── Accent colour safety ─────────────
   Users pick any accent colour. Text drawn in that colour, or on top of it,
   must stay readable on paper, so templates use these instead of the raw value. */

const parseHex = (hex) => {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(trim(hex));
  if (!m) return null;
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
};

const toHex = (rgb) => `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`;

// WCAG relative luminance and contrast ratio.
const luminance = (rgb) => {
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** WCAG contrast ratio between two hex colours (1–21); null if either isn't a hex colour. */
export const contrastRatio = (a, b) => {
  const x = parseHex(a);
  const y = parseHex(b);
  if (!x || !y) return null;
  const [hi, lo] = [luminance(x), luminance(y)].sort((m, n) => n - m);
  return (hi + 0.05) / (lo + 0.05);
};

/**
 * The accent colour, darkened just enough to be readable as text on white
 * (contrast ≥ 4.5:1, WCAG AA). Dark accents come back unchanged; anything
 * that isn't a hex colour falls back to near-black.
 */
export const inkAccent = (hex) => {
  let rgb = parseHex(hex);
  if (!rgb) return "#1f2937";
  for (let i = 0; i < 40 && contrastRatio(toHex(rgb), "#ffffff") < 4.5; i++) rgb = rgb.map((c) => c * 0.92);
  return toHex(rgb);
};

/** Text colour for use on an accent-coloured fill: white when it reads well (≥ 4.5:1), otherwise near-black. */
export const onAccent = (hex) => {
  const white = contrastRatio(hex, "#ffffff");
  if (white === null) return "#ffffff";
  return white >= 4.5 || white >= contrastRatio(hex, "#111827") ? "#ffffff" : "#111827";
};
