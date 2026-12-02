/**
 * Unit: PDF page splitting and file names (lib/pdf.js), the shared template
 * helpers (templates/parts.js), fresher helpers, and the sanitiser rules for
 * resume type, links and achievements.
 */
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { pageStarts, pdfFileName } from "../../client/src/lib/pdf.js";
import {
  contactItems,
  contrastRatio,
  dateRange,
  degreeText,
  entries,
  inkAccent,
  lines,
  onAccent,
  opensInNewTab,
  sectionOrder,
  textItems,
} from "../../client/src/templates/parts.js";
import { isFresher, summaryTitle } from "../../client/src/configs/resume.js";
import { buildResumeUpdate } from "../../server/controllers/resumeController.js";
import { HttpError } from "../../server/utils/httpError.js";

const PAGE_H = 1056;
const USER = "507f1f77bcf86cd799439011";

/** Lines of text 20 px tall with 4 px gaps, from y=0 down to `height`. */
const textLines = (height, { from = 0, step = 24, size = 20 } = {}) => {
  const boxes = [];
  for (let y = from; y + size <= height; y += step) boxes.push([y, y + size]);
  return boxes;
};

describe("pageStarts — where the PDF is cut into pages", () => {
  test("content that fits on one page is not split", () => {
    assert.deepEqual(pageStarts(textLines(1000), 1000), [0]);
    assert.deepEqual(pageStarts(textLines(PAGE_H), PAGE_H), [0]);
  });

  test("cuts never pass through a line of text", () => {
    for (const height of [1100, 2000, 3500, 5000]) {
      const boxes = textLines(height);
      const starts = pageStarts(boxes, height);
      for (const cut of starts.slice(1)) {
        const through = boxes.find(([t, b]) => t < cut && b > cut);
        assert.equal(through, undefined, `height ${height}: cut at ${cut} goes through a line ${through}`);
      }
    }
  });

  test("every page's content fits on the page (first page full height, later pages leave a top margin)", () => {
    const height = 4800;
    const starts = pageStarts(textLines(height), height);
    starts.forEach((start, i) => {
      const end = starts[i + 1] ?? height;
      const room = i === 0 ? PAGE_H : PAGE_H - 40;
      assert.ok(end - start <= room, `page ${i + 1} holds ${end - start}px, room ${room}`);
      assert.ok(end > start, "pages make progress");
    });
    assert.ok(starts.length >= 5);
  });

  test("two columns: a cut must clear both columns", () => {
    // Left column: 20 px lines every 24 px. Right column: smaller 15 px lines
    // starting lower, so the columns only share a gap now and then.
    const boxes = [...textLines(2000), ...textLines(2000, { from: 6, step: 24, size: 15 })];
    const starts = pageStarts(boxes, 2000);
    for (const cut of starts.slice(1)) assert.ok(!boxes.some(([t, b]) => t < cut && b > cut), `cut ${cut} splits a line`);
  });

  test("a single block taller than a page is cut at the page limit instead of looping forever", () => {
    const starts = pageStarts([[0, 3000]], 3000);
    assert.ok(starts.length >= 3);
    starts.slice(1).forEach((cut, i) => assert.ok(cut > starts[i]));
  });

  test("keep-together boxes move a whole entry to the next page when there is a clear gap above it", () => {
    const boxes = textLines(2000);
    // An entry (title + bullets) spanning the natural cut point.
    const entry = [960, 1100, true];
    const starts = pageStarts([...boxes, entry], 2000);
    assert.ok(starts[1] <= entry[0] + 1, `cut ${starts[1]} splits the entry starting at ${entry[0]}`);
    assert.ok(starts[1] > PAGE_H / 2, "the cut still uses the lower half of the page");
    for (const cut of starts.slice(1)) assert.ok(!boxes.some(([t, b]) => t < cut && b > cut), `cut ${cut} splits a line`);
  });

  test("keep-together boxes give way when they leave no clear point in the lower half of the page", () => {
    const boxes = textLines(2000);
    const huge = [400, 1500, true]; // soft box covering the whole lower half
    const starts = pageStarts([...boxes, huge], 2000);
    assert.ok(starts[1] > PAGE_H / 2 && starts[1] <= PAGE_H, `cut ${starts[1]}`);
    for (const cut of starts.slice(1)) assert.ok(!boxes.some(([t, b]) => t < cut && b > cut), `cut ${cut} splits a line`);
  });
});

describe("pdfFileName", () => {
  test("named after the person, safe for every operating system", () => {
    assert.equal(pdfFileName({ personal_info: { full_name: "Jane Doe" } }), "Jane_Doe_Resume.pdf");
    assert.equal(pdfFileName({ personal_info: { full_name: "  Ana  María López " } }), "Ana_María_López_Resume.pdf");
    assert.equal(pdfFileName({ personal_info: { full_name: 'a/b\\c:d*e?"f<g>h|' } }), "a_b_c_d_e_f_g_h_Resume.pdf");
    assert.equal(pdfFileName({ personal_info: {}, title: "My Resume" }), "My_Resume.pdf", "no double 'Resume'");
    assert.equal(pdfFileName({ personal_info: { full_name: "***" } }), "Resume.pdf");
    assert.equal(pdfFileName(undefined), "Resume.pdf");
  });
});

describe("template helpers", () => {
  test("contactItems: order, safe links and extra links", () => {
    const items = contactItems({
      personal_info: { email: "a@b.co", phone: "+1 2", location: "Pune", linkedin: "http://linkedin.com/in/a", github: "", website: "a.dev" },
      links: [{ label: "LeetCode", url: "leetcode.com/u/a" }, { label: "Trap", url: "javascript:alert(1)" }, { label: "Blank", url: "" }, { url: "kaggle.com/a" }],
    });
    assert.deepEqual(
      items.map((i) => i.key),
      ["email", "phone", "location", "linkedin", "website", "link-0", "link-1", "link-2"],
    );
    const byKey = Object.fromEntries(items.map((i) => [i.key, i]));
    assert.equal(byKey.email.href, "mailto:a@b.co");
    assert.equal(byKey.phone.href, undefined, "phone is plain text");
    assert.equal(byKey.linkedin.href, "http://linkedin.com/in/a");
    assert.equal(byKey.linkedin.text, "LinkedIn", "profiles show as clickable names");
    assert.equal(byKey.website.text, "Website");
    assert.equal(byKey.website.href, "https://a.dev");
    assert.equal(byKey["link-0"].href, "https://leetcode.com/u/a");
    assert.equal(byKey["link-0"].text, "LeetCode");
    assert.equal(byKey["link-1"].href, undefined, "unsafe link is not clickable");
    assert.equal(byKey["link-2"].text, "kaggle.com/a", "unlabelled link shows its address");
  });

  test("contactItems copes with an empty resume", () => {
    assert.deepEqual(contactItems({}), []);
  });

  test("dateRange, lines and degreeText", () => {
    assert.equal(dateRange("2022-03", "2024-01", false), "Mar 2022 – Jan 2024");
    assert.equal(dateRange("2022-03", "", true), "Mar 2022 – Present");
    assert.equal(dateRange("", "", false), "");
    assert.equal(dateRange("2020", "Present", false), "2020 – Present");
    assert.deepEqual(lines("one\n\n  two  \n"), ["one", "two"]);
    assert.deepEqual(lines(undefined), []);
    assert.equal(degreeText({ degree: "B.Tech", field: "CSE" }), "B.Tech in CSE");
    assert.equal(degreeText({ degree: "Class XII" }), "Class XII");
  });

  test("lines drops blank lines and pasted bullet markers, but keeps a leading minus sign", () => {
    assert.deepEqual(lines("• Led a team\n\n- Shipped X\n* Fixed Y\n–Cut costs\n●  Grew Z\n▪ Won"), ["Led a team", "Shipped X", "Fixed Y", "Cut costs", "Grew Z", "Won"]);
    assert.deepEqual(lines("-40% build time\n•\n-  \n"), ["-40% build time"], "a marker alone is a blank line");
  });

  test("contactItems trims the email and other fields", () => {
    const items = contactItems({ personal_info: { email: "  a@b.co ", phone: "  ", location: " Pune " } });
    assert.deepEqual(items.map((i) => [i.key, i.text, i.href]), [["email", "a@b.co", "mailto:a@b.co"], ["location", "Pune", undefined]]);
  });

  test("entries skips blank form rows; textItems skips blank strings", () => {
    const rows = [{ company: "", position: " ", is_current: false }, { company: "Acme" }, null, { issue_date: new Date(0) }];
    assert.deepEqual(entries(rows), [{ company: "Acme" }, { issue_date: new Date(0) }]);
    assert.deepEqual(entries(undefined), []);
    assert.deepEqual(textItems([" React ", "", "  ", "Go"]), ["React", "Go"]);
  });

  test("sectionOrder: freshers lead with education then projects, before experience", () => {
    const order = ["summary", "experience", "project", "education", "skills"];
    assert.deepEqual(sectionOrder({ resume_type: "standard" }, order), order);
    assert.deepEqual(sectionOrder({ resume_type: "fresher" }, order), ["summary", "education", "project", "experience", "skills"]);
    assert.deepEqual(sectionOrder({ resume_type: "fresher" }, ["summary", "experience", "project"]), ["summary", "project", "experience"]);
    assert.deepEqual(sectionOrder({ resume_type: "fresher" }, ["skills", "education"]), ["skills", "education"], "no experience: unchanged");
  });

  test("opensInNewTab: web links only", () => {
    assert.equal(opensInNewTab("https://a.dev"), true);
    assert.equal(opensInNewTab("mailto:a@b.co"), false);
    assert.equal(opensInNewTab("tel:+1"), false);
    assert.equal(opensInNewTab(undefined), false);
  });

  test("inkAccent: accent text stays readable on white (≥ 4.5:1)", () => {
    for (const hex of ["#7a1a28", "#b3263a", "#a8843f", "#1f1b24", "#475569", "#1e3a8a", "#3b82f6", "#6d28d9", "#166534", "#10b981", "#0f766e", "#c2410c", "#ffff00", "#ffffff", "#abc"]) {
      const ink = inkAccent(hex);
      assert.match(ink, /^#[0-9a-f]{6}$/);
      assert.ok(contrastRatio(ink, "#ffffff") >= 4.5, `${hex} → ${ink}: ${contrastRatio(ink, "#ffffff")}`);
    }
    assert.equal(inkAccent("#1e3a8a"), "#1e3a8a", "dark accents are unchanged");
    assert.equal(inkAccent("not a colour"), "#1f2937");
  });

  test("onAccent: white on dark accents, near-black on light ones", () => {
    assert.equal(onAccent("#1e3a8a"), "#ffffff");
    assert.equal(onAccent("#7a1a28"), "#ffffff");
    assert.equal(onAccent("#10b981"), "#111827");
    assert.equal(onAccent("#ffff00"), "#111827");
    assert.equal(onAccent("oops"), "#ffffff");
    assert.ok(Math.abs(contrastRatio("#000000", "#ffffff") - 21) < 0.01);
  });

  test("fresher helpers", () => {
    assert.equal(isFresher({ resume_type: "fresher" }), true);
    assert.equal(isFresher({ resume_type: "standard" }), false);
    assert.equal(isFresher(undefined), false);
    assert.equal(summaryTitle({ resume_type: "fresher" }), "Career Objective");
    assert.equal(summaryTitle({}), "Professional Summary");
  });
});

describe("sanitiser: resume type, links and achievements", () => {
  const rejects400 = (data) =>
    assert.rejects(buildResumeUpdate(data, USER), (e) => e instanceof HttpError && e.status === 400);

  test("resume_type accepts only standard and fresher", async () => {
    assert.equal((await buildResumeUpdate({ resume_type: "fresher" }, USER)).resume_type, "fresher");
    for (const resume_type of ["", "Fresher", "admin", 0, null, ["fresher"]]) await rejects400({ resume_type });
  });

  test("links: unsafe URLs make the whole link disappear; limit 20", async () => {
    const { links } = await buildResumeUpdate(
      { links: [{ label: "A", url: "a.dev" }, { label: "B", url: "vbscript:x" }, { label: "C" }, { label: "D", url: "  " }] },
      USER,
    );
    assert.deepEqual(links, [{ label: "A", url: "a.dev" }]);
    await rejects400({ links: Array.from({ length: 21 }, () => ({ url: "a.dev" })) });
    await rejects400({ links: [{ label: ["x"], url: "a.dev" }] });
  });

  test("achievements: trimmed, blanks removed, limit 50", async () => {
    assert.deepEqual((await buildResumeUpdate({ achievements: [" a ", "", "b"] }, USER)).achievements, ["a", "b"]);
    await rejects400({ achievements: Array(51).fill("x") });
    await rejects400({ achievements: [{}] });
  });
});
