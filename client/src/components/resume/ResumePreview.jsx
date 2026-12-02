/**
 * Full-size, printable rendering of a resume in its chosen template, colour
 * and font. Used by ResumeBuilder (live preview) and PublicResume.
 *
 * The page is always laid out at the true page width (8.5in = 816px, the
 * width lib/pdf.js renders the PDF at), so its line breaks and page breaks
 * match the downloaded PDF, then scaled down with a CSS transform to fit a
 * narrower column (never scaled up). Print CSS (index.css) prints
 * #resume-preview itself, so the scaling is switched off for print.
 *
 * `onPageCount(n)` (optional) reports how many PDF pages the resume will
 * take, using the same page-break rule as the PDF export (pageStarts).
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { getFontStack, getTemplate } from "../../configs/design";
import { pageStarts } from "../../lib/pdf";

const PAGE_WIDTH = 816; // 8.5in at 96dpi — the PDF's page width

// Vertical extents [top, bottom] of every line of text and every image in
// `root`, in unscaled page px (the on-screen rects are divided by `scale`).
const contentBoxes = (root, scale) => {
  const origin = root.getBoundingClientRect().top;
  const boxes = [];
  const range = document.createRange();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent.trim()) continue;
    range.selectNodeContents(node);
    for (const r of range.getClientRects()) if (r.height > 0) boxes.push([(r.top - origin) / scale, (r.bottom - origin) / scale]);
  }
  for (const el of root.querySelectorAll("img, svg")) {
    const r = el.getBoundingClientRect();
    if (r.height > 0) boxes.push([(r.top - origin) / scale, (r.bottom - origin) / scale]);
  }
  return boxes;
};

// The printable resume. Only one per page — print CSS targets #resume-preview.
const ResumePreview = ({ data, template, accentColor, fontFamily, classes = "", onPageCount }) => {
  const Template = getTemplate(template).component;
  const image = data.personal_info?.image;
  const frameRef = useRef(null);
  const pageRef = useRef(null);
  const [frameWidth, setFrameWidth] = useState(PAGE_WIDTH);
  const [pageHeight, setPageHeight] = useState(0);

  // A freshly picked photo is a File until saved — give templates a URL for it.
  const localImageUrl = useMemo(
    () => (image && typeof image === "object" ? URL.createObjectURL(image) : null),
    [image],
  );
  useEffect(() => () => localImageUrl && URL.revokeObjectURL(localImageUrl), [localImageUrl]);

  // Track the column width and the page's natural height. Measured before
  // paint, so the page never flashes at full size.
  useLayoutEffect(() => {
    const frame = frameRef.current;
    const page = pageRef.current;
    if (!frame || !page) return;
    const measure = () => {
      if (frame.clientWidth > 0) setFrameWidth(frame.clientWidth);
      setPageHeight(page.offsetHeight);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    observer.observe(page);
    return () => observer.disconnect();
  }, []);

  const scale = Math.min(1, frameWidth / PAGE_WIDTH);

  // Page count for the "2 pages" badge, recomputed shortly after edits settle.
  useEffect(() => {
    if (!onPageCount || !pageHeight) return;
    const timer = setTimeout(() => {
      const page = pageRef.current;
      const rect = page?.getBoundingClientRect();
      if (!rect?.height || !page.offsetHeight) return; // hidden (e.g. the mobile editor view is showing)
      const actualScale = rect.height / page.offsetHeight;
      onPageCount(pageStarts(contentBoxes(page, actualScale), Math.ceil(page.offsetHeight)).length);
    }, 250);
    return () => clearTimeout(timer);
  }, [onPageCount, pageHeight, scale, data, template, accentColor, fontFamily]);

  const renderData = localImageUrl
    ? { ...data, personal_info: { ...data.personal_info, image: localImageUrl } }
    : data;

  return (
    // The frame reserves the scaled page's height (the transform doesn't change layout size).
    <div
      ref={frameRef}
      className={`mx-auto w-full max-w-[816px] overflow-hidden h-(--frame-h) shadow-[0_0_0_1px_rgb(0_0_0/0.5),0_24px_48px_-24px_rgb(0_0_0/0.9)] print:h-auto print:max-w-none print:overflow-visible print:shadow-none ${classes}`}
      style={{ "--frame-h": pageHeight ? `${pageHeight * scale}px` : "auto" }}
    >
      <div
        className="w-[816px] origin-top-left [transform:scale(var(--page-scale))] print:w-auto print:[transform:none]"
        style={{ "--page-scale": scale }}
      >
        <div
          ref={pageRef}
          id="resume-preview"
          className="resume-doc paper shadow-none!"
          style={{ fontFamily: getFontStack(fontFamily) }}
        >
          <Template data={renderData} accentColor={accentColor} />
        </div>
      </div>
    </div>
  );
};

export default ResumePreview;
