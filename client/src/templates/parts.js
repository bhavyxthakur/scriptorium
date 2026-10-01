/**
 * Shared helpers for the resume templates (used by the Graduate, Elegant,
 * Sidebar and Compact templates).
 *
 * Every link goes through toHref (configs/links.js), so user-written links can
 * never run script, and a template only decides how things look.
 */
import { Github, Globe, Link2, Linkedin, Mail, MapPin, Phone } from "lucide-react";
import { displayLink, toHref } from "../configs/links.js";
import { formatMonth } from "../configs/resume.js";

/**
 * The contact line, in display order: email, phone, location, LinkedIn,
 * GitHub, website, then the extra links added in the builder.
 * Each item is { key, icon, text, href? } — items without `href` are plain text.
 * Profiles appear as clickable names ("LinkedIn"), extra links by their label.
 */
export const contactItems = (data) => {
  const p = data.personal_info || {};
  const profile = (key, icon, value, label) => value && { key, icon, text: label, href: toHref(value) };
  return [
    p.email && { key: "email", icon: Mail, text: p.email, href: toHref(`mailto:${p.email.trim()}`) },
    p.phone && { key: "phone", icon: Phone, text: p.phone },
    p.location && { key: "location", icon: MapPin, text: p.location },
    profile("linkedin", Linkedin, p.linkedin, "LinkedIn"),
    profile("github", Github, p.github, "GitHub"),
    profile("website", Globe, p.website, "Website"),
    ...(data.links || [])
      .filter((link) => link.url)
      .map((link, i) => ({ key: `link-${i}`, icon: Link2, text: link.label || displayLink(link.url), href: toHref(link.url) })),
  ].filter(Boolean);
};

/** "Mar 2022 – Present", "Mar 2022 – Jan 2024", or just one side if the other is empty. */
export const dateRange = (start, end, isCurrent) => {
  const to = isCurrent ? "Present" : formatMonth(end);
  return [formatMonth(start), to].filter(Boolean).join(" – ");
};

/** A description split into its non-empty lines (templates show each line as a bullet). */
export const lines = (text) => (text || "").split("\n").map((l) => l.trim()).filter(Boolean);

/** "B.Tech in Computer Science" from degree + field. */
export const degreeText = (edu) => [edu.degree, edu.field].filter(Boolean).join(" in ");
