/**
 * Design registry: every template, typeface and preset accent colour a resume
 * can use.
 *
 * A resume stores only ids/values (`template`, `font_family`, `accent_color`);
 * this file maps them to what is rendered. To add a template, create it in
 * src/templates/ and append an entry to TEMPLATES — the DesignPanel, preview
 * and thumbnails pick it up automatically. Font stacks must also be loaded by
 * the Google Fonts <link> in client/index.html.
 *
 * Used by ResumePreview, ScaledResume, DesignPanel, ResumeItems and the
 * landing-page TemplatesShowcase.
 */
import ClassicTemplate from "../templates/ClassicTemplate";
import ModernTemplate from "../templates/ModernTemplate";
import MinimalImageTemplate from "../templates/MinimalImageTemplate";
import MinimalTemplate from "../templates/MinimalTemplate";
import MinimalistTemplate from "../templates/MinimalistTemplate";
import CreativeVisualTemplate from "../templates/CreativeVisualTemplate";
import CorporateATSTemplate from "../templates/CorporateATSTemplate";
import ModernProTemplate from "../templates/ModernProTemplate";
import GraduateTemplate from "../templates/GraduateTemplate";
import ElegantTemplate from "../templates/ElegantTemplate";
import SidebarTemplate from "../templates/SidebarTemplate";
import CompactTemplate from "../templates/CompactTemplate";

// `id` is persisted on saved resumes, so existing ids must never change —
// only `name` and `description` are safe to edit.
export const TEMPLATES = [
  {
    id: "classic",
    name: "Classic",
    description: "Traditional centred header with clear, ruled sections.",
    component: ClassicTemplate,
  },
  {
    id: "modern",
    name: "Modern",
    description: "Bold colour-band header, dated entries and skill pills.",
    component: ModernTemplate,
  },
  {
    id: "minimal-image",
    name: "Portrait",
    description: "Round profile photo, with contact and skills in a side column.",
    component: MinimalImageTemplate,
  },
  {
    id: "minimal",
    name: "Minimal",
    description: "Light headings, plain text and generous whitespace.",
    component: MinimalTemplate,
  },
  {
    id: "creativeVisual",
    name: "Creative Visual",
    description: "Experience timeline, project cards and accent details for creative roles.",
    component: CreativeVisualTemplate,
  },
  {
    id: "minimalist",
    name: "Minimalist",
    description: "Centred header with bold section titles on tinted bands.",
    component: MinimalistTemplate,
  },
  {
    id: "modernProTemplate",
    name: "Executive",
    description: "Senior two-column layout with an optional photo.",
    component: ModernProTemplate,
  },
  {
    id: "corporateATSTemplate",
    name: "Corporate ATS",
    description: "Plain single column with no photo or icons, for applicant-tracking systems.",
    component: CorporateATSTemplate,
  },
  {
    // Fresher resumes start on this one (see createResume in the server's resumeController).
    id: "graduate",
    name: "Graduate",
    description: "Made for freshers: objective, education and projects first.",
    component: GraduateTemplate,
  },
  {
    id: "elegant",
    name: "Elegant",
    description: "Centred and refined, with spaced capitals and fine rules.",
    component: ElegantTemplate,
  },
  {
    id: "sidebar",
    name: "Sidebar",
    description: "Two columns with a coloured sidebar for contact and skills.",
    component: SidebarTemplate,
  },
  {
    id: "compact",
    name: "Compact",
    description: "Dense, ATS-friendly single column that fits more on one page.",
    component: CompactTemplate,
  },
];

// Unknown or missing ids fall back to the first entry, so an old or corrupt
// value still renders instead of crashing.
export const getTemplate = (id) =>
  TEMPLATES.find((t) => t.id === id) || TEMPLATES[0];

// `stack` is the CSS font-family applied to the resume wrapper element.
export const FONTS = [
  { id: "inter", name: "Inter", style: "Modern Sans", stack: '"Inter", sans-serif' },
  { id: "lato", name: "Lato", style: "Friendly Sans", stack: '"Lato", sans-serif' },
  { id: "ibm-plex", name: "IBM Plex Sans", style: "Technical", stack: '"IBM Plex Sans", sans-serif' },
  { id: "eb-garamond", name: "EB Garamond", style: "Old-Style Serif", stack: '"EB Garamond", serif' },
  { id: "merriweather", name: "Merriweather", style: "Readable Serif", stack: '"Merriweather", serif' },
  { id: "libre-baskerville", name: "Libre Baskerville", style: "Scholarly", stack: '"Libre Baskerville", serif' },
  { id: "playfair", name: "Playfair Display", style: "Editorial", stack: '"Playfair Display", serif' },
  { id: "cormorant", name: "Cormorant Garamond", style: "Elegant Serif", stack: '"Cormorant Garamond", serif' },
  { id: "jetbrains", name: "JetBrains Mono", style: "Developer", stack: '"JetBrains Mono", monospace' },
  { id: "roboto", name: "Roboto", style: "Neutral Sans", stack: '"Roboto", sans-serif' },
  { id: "open-sans", name: "Open Sans", style: "Clear Sans", stack: '"Open Sans", sans-serif' },
  { id: "poppins", name: "Poppins", style: "Geometric", stack: '"Poppins", sans-serif' },
  { id: "montserrat", name: "Montserrat", style: "Bold Modern", stack: '"Montserrat", sans-serif' },
  { id: "raleway", name: "Raleway", style: "Light & Stylish", stack: '"Raleway", sans-serif' },
  { id: "source-serif", name: "Source Serif 4", style: "Contemporary Serif", stack: '"Source Serif 4", serif' },
  { id: "crimson-pro", name: "Crimson Pro", style: "Book Serif", stack: '"Crimson Pro", serif' },
];

export const getFontStack = (id) =>
  (FONTS.find((f) => f.id === id) || FONTS[0]).stack;

// Preset swatches. Keep values lowercase: DesignPanel lowercases the saved
// colour before comparing it with these to highlight the selected swatch.
// Users can also pick any custom hex colour.
export const ACCENTS = [
  { name: "Burgundy", value: "#7a1a28" },
  { name: "Crimson", value: "#b3263a" },
  { name: "Gold", value: "#a8843f" },
  { name: "Charcoal", value: "#1f1b24" },
  { name: "Slate", value: "#475569" },
  { name: "Navy", value: "#1e3a8a" },
  { name: "Blue", value: "#3b82f6" },
  { name: "Purple", value: "#6d28d9" },
  { name: "Forest", value: "#166534" },
  { name: "Emerald", value: "#10b981" },
  { name: "Teal", value: "#0f766e" },
  { name: "Orange", value: "#c2410c" },
];
