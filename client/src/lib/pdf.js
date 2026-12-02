/**
 * One-click PDF download of a rendered resume (the #resume-preview element).
 *
 * How it works:
 *   1. The resume is copied off-screen at its true page width (8.5 in = 816 px),
 *      so it lays out exactly as on paper whatever the screen size.
 *   2. html2canvas-pro draws the copy onto a canvas at 2× resolution.
 *   3. The canvas is cut into US Letter pages. Cuts are placed between lines of
 *      text (never through one) — preferably between entries and not just after
 *      a section heading — and continuation pages get a small top margin.
 *   4. jsPDF assembles the pages; every <a> in the resume becomes a clickable
 *      link at the same position, so profile links and project links still work.
 *
 * The two libraries (~600 kB) are downloaded on first use only.
 * The pages are images, so text can't be selected. The builder's "Print"
 * option makes a text-based PDF through the browser for applicant-tracking
 * systems that read the text.
 */

const PAGE_W = 816; // CSS px of a US Letter page at 96 dpi
const PAGE_H = 1056;
const PT_PER_PX = 612 / PAGE_W; // jsPDF's letter page is 612 × 792 pt
const SCALE = 2; // canvas resolution multiplier (sharp text when zoomed or printed)
const TOP_PAD = 40; // px of white space above content on pages 2+
const BOTTOM_PAD = 32; // px kept free at the bottom of a page that continues

/** Vertical extents [top, bottom] of every line of text and every image, relative to `root`. */
const contentBoxes = (root) => {
  const origin = root.getBoundingClientRect().top;
  const boxes = [];
  const range = document.createRange();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent.trim()) continue;
    range.selectNodeContents(node);
    for (const r of range.getClientRects()) if (r.height > 0) boxes.push([r.top - origin, r.bottom - origin]);
  }
  for (const el of root.querySelectorAll("img, svg")) {
    const r = el.getBoundingClientRect();
    if (r.height > 0) boxes.push([r.top - origin, r.bottom - origin]);
  }
  return [...boxes, ...keepBoxes(root, origin)];
};

const KEEP_MAX = 300; // px: a taller [data-keep] entry may be split between its lines
const HEADING_KEEP = 64; // px of a section's start kept on the same page as its heading

/**
 * "Soft" boxes [top, bottom, true] that a page cut avoids when it can:
 *   - a whole entry marked `data-keep` (templates/blocks.jsx), if it is short
 *     enough to move to the next page;
 *   - otherwise the entry's title together with its first bullet;
 *   - each section heading (h2) together with the start of its section.
 */
const keepBoxes = (root, origin) => {
  const extent = (el) => {
    const r = el.getBoundingClientRect();
    return [r.top - origin, r.bottom - origin, r.height];
  };
  const boxes = [];
  for (const el of root.querySelectorAll("[data-keep]")) {
    const [top, bottom, height] = extent(el);
    if (height <= 0) continue;
    if (height <= KEEP_MAX) boxes.push([top, bottom, true]);
    else if (el.querySelector("li")) boxes.push([top, extent(el.querySelector("li"))[1], true]);
  }
  for (const heading of root.querySelectorAll("h2")) {
    const [top, bottom, height] = extent(heading);
    const next = heading.nextElementSibling;
    if (height > 0 && next) boxes.push([top, Math.min(extent(next)[1], bottom + HEADING_KEEP), true]);
  }
  return boxes;
};

/**
 * Where each page starts, in px from the top of the resume. A cut is placed at
 * the lowest point on the page that doesn't pass through a line of text or an
 * image (boxes [top, bottom]) — and, when such a point exists, not through a
 * keep-together box either (boxes [top, bottom, true]: an entry, or a heading
 * with the start of its section). Only if there is no clear point in the lower
 * half of the page is a line cut.
 */
export const pageStarts = (boxes, height) => {
  const hard = boxes.filter((box) => !box[2]);
  const starts = [0];
  let start = 0;
  while (height - start > (starts.length === 1 ? PAGE_H : PAGE_H - TOP_PAD)) {
    const room = (starts.length === 1 ? PAGE_H : PAGE_H - TOP_PAD) - BOTTOM_PAD;
    const limit = start + room;
    const lowestClear = (blockers) => {
      const clear = (y) => !blockers.some(([t, b]) => t < y && b > y);
      const candidates = boxes.map(([, b]) => Math.ceil(b) + 1).filter((y) => y > start + room / 2 && y <= limit && clear(y));
      return candidates.length ? Math.max(...candidates) : null;
    };
    const cut = lowestClear(boxes) ?? lowestClear(hard) ?? limit;
    starts.push(cut);
    start = cut;
  }
  return starts;
};

/** "Jane Doe" → "Jane_Doe_Resume.pdf" (safe on every operating system). */
export const pdfFileName = (resume) => {
  const base = (resume?.personal_info?.full_name || resume?.title || "Resume").trim();
  const safe = base.replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "") || "Resume";
  return `${safe}${/resume$/i.test(safe) ? "" : "_Resume"}.pdf`;
};

/** Render `source` (normally #resume-preview) to a PDF and download it as `fileName`. */
export const downloadResumePdf = async (source, fileName) => {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas-pro"), import("jspdf")]);

  // Off-screen copy at true page width.
  const holder = document.createElement("div");
  holder.style.cssText = `position:fixed;left:-${PAGE_W * 3}px;top:0;width:${PAGE_W}px;background:#fff;`;
  const copy = source.cloneNode(true);
  copy.removeAttribute("id"); // keep #resume-preview unique (print CSS targets it)
  copy.style.width = `${PAGE_W}px`;
  copy.style.boxShadow = "none";
  copy.style.borderRadius = "0";
  holder.appendChild(copy);
  document.body.appendChild(holder);

  try {
    await document.fonts.ready;
    await Promise.all([...copy.querySelectorAll("img")].map((img) => img.decode().catch(() => {})));

    const height = Math.ceil(copy.getBoundingClientRect().height);
    const starts = pageStarts(contentBoxes(copy), height);
    const canvas = await html2canvas(copy, { scale: SCALE, useCORS: true, backgroundColor: "#ffffff", logging: false });

    const pdf = new jsPDF({ unit: "pt", format: "letter", compress: true });
    const page = document.createElement("canvas");
    page.width = PAGE_W * SCALE;
    page.height = PAGE_H * SCALE;
    const ctx = page.getContext("2d");

    starts.forEach((start, i) => {
      const end = starts[i + 1] ?? height;
      const offset = i === 0 ? 0 : TOP_PAD;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, page.width, page.height);
      ctx.drawImage(canvas, 0, start * SCALE, page.width, (end - start) * SCALE, 0, offset * SCALE, page.width, (end - start) * SCALE);
      if (i > 0) pdf.addPage("letter");
      pdf.addImage(page.toDataURL("image/jpeg", 0.95), "JPEG", 0, 0, 612, 792, undefined, "FAST");
    });

    // Clickable links, placed on the page that holds them.
    const origin = copy.getBoundingClientRect();
    for (const a of copy.querySelectorAll("a[href]")) {
      const url = a.getAttribute("href");
      for (const r of a.getClientRects()) {
        const top = r.top - origin.top;
        const index = starts.findLastIndex((s) => s <= top);
        const y = top - starts[index] + (index === 0 ? 0 : TOP_PAD);
        pdf.setPage(index + 1);
        pdf.link((r.left - origin.left) * PT_PER_PX, y * PT_PER_PX, r.width * PT_PER_PX, r.height * PT_PER_PX, { url });
      }
    }

    pdf.save(fileName);
    return starts.length;
  } finally {
    holder.remove();
  }
};
