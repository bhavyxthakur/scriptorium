/**
 * Circular 0–100 score gauge with the number in the middle and a caption.
 * Used by the Enhancer (resume score / job match) and the landing-page
 * EnhancerSpotlight mock-up.
 */
import { scoreTone } from "./scoreTone";

const ScoreRing = ({ value, label, size = "size-28" }) => {
  // The arc is a dashed circle stroke: dash length = circumference, and the
  // offset hides the unfilled share. The SVG is rotated -90° so it starts at 12 o'clock.
  const r = 34;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, value));

  return (
    <div className="flex flex-col items-center gap-2">
      <div className={`relative ${size}`}>
        <svg viewBox="0 0 80 80" className="size-full -rotate-90">
          <circle cx="40" cy="40" r={r} stroke="#232328" strokeWidth="6" fill="none" />
          <circle
            cx="40"
            cy="40"
            r={r}
            stroke="#e5383b"
            strokeWidth="6"
            fill="none"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - clamped / 100)}
            style={{ transition: "stroke-dashoffset 1s cubic-bezier(.2,.7,.2,1)" }}
          />
        </svg>
        <span className={`absolute inset-0 grid place-items-center text-2xl font-semibold tabular-nums ${scoreTone(value)}`}>
          {value}
        </span>
      </div>
      <span className="text-xs text-bone-500">{label}</span>
    </div>
  );
};

export default ScoreRing;
