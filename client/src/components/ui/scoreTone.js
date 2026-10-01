/**
 * scoreTone — text colour class for a 0–100 score: below 60 is flagged in red,
 * 60 and above stays neutral. Shared by ScoreRing and the Enhancer's
 * section-by-section scores.
 */
export const scoreTone = (value) => (value >= 60 ? "text-bone-50" : "text-accent-400");
