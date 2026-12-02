/**
 * Small shared helpers and constants for the workspace components.
 */

// Human-friendly "edited …" time: today / yesterday / N days ago / N wk ago,
// then a short date (e.g. "3 Mar 2025") from 30 days on. Counts calendar days
// in local time, so 23:00 yesterday is "yesterday" even at 08:00 today.
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

export const relativeTime = (date) => {
  if (!date) return "";
  const then = new Date(date);
  if (Number.isNaN(then.getTime())) return "";
  const days = Math.round((startOfDay(new Date()) - startOfDay(then)) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  if (days < 30) return `${Math.floor(days / 7)} wk ago`;
  return then.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
};

// Swatches offered in the folder dialog; the first is the default.
export const FOLDER_COLORS = ["#c9a45c", "#c23a4c", "#8b5cf6", "#3b82f6", "#10b981", "#f97316", "#9a9183"];

// Custom drag-and-drop MIME type carrying a resume id. Drop targets check for
// it, so dragging other things (files, links, text) onto a folder is ignored.
export const DRAG_TYPE ="application/x-scriptorium-resume";
