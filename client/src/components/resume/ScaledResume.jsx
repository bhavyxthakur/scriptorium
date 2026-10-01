/**
 * Non-interactive miniature of a resume: the real template rendered at full
 * page size, then CSS-scaled down to fit whatever width its container has.
 *
 * Used for workspace cards, DesignPanel template choices, the Enhancer
 * preview, and the landing-page / Login mock-ups. `template`, `accentColor`
 * and `fontFamily` override the resume's own values (for "try this design"
 * previews). Hidden from assistive tech, as it duplicates visible content.
 */
import { useEffect, useRef, useState } from "react";
import { getFontStack, getTemplate } from "../../configs/design";

const PAGE_WIDTH = 816; // 8.5in at 96dpi
const PAGE_RATIO = 11 / 8.5; // US Letter height / width

// Renders a real resume template shrunk to fit its container (thumbnails, galleries).
const ScaledResume = ({ data, template, accentColor, fontFamily, className = "" }) => {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);

  // Track the container's width so the thumbnail rescales with responsive layouts.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const Template = getTemplate(template ?? data?.template).component;
  // The template always lays out at a true 816px page width (so its text wraps
  // exactly as on paper) and is then shrunk by this factor from the top-left
  // corner. The outer box keeps the page's aspect ratio and clips any overflow.
  const scale = width / PAGE_WIDTH;
  // unsaved photo uploads are File objects; thumbnails just skip them
  const safeData =
    data?.personal_info?.image && typeof data.personal_info.image !== "string"
      ? { ...data, personal_info: { ...data.personal_info, image: "" } }
      : data;

  return (
    <div
      ref={ref}
      className={`relative w-full overflow-hidden bg-white ${className}`}
      style={{ aspectRatio: `1 / ${PAGE_RATIO}` }}
      aria-hidden="true"
    >
      {/* Wait for the first measurement, so the page never flashes at full size. */}
      {width > 0 && (
        <div
          className="resume-doc pointer-events-none absolute left-0 top-0 origin-top-left select-none"
          style={{
            width: PAGE_WIDTH,
            transform: `scale(${scale})`,
            fontFamily: getFontStack(fontFamily ?? data?.font_family),
          }}
        >
          <Template data={safeData} accentColor={accentColor ?? data?.accent_color} />
        </div>
      )}
    </div>
  );
};

export default ScaledResume;
