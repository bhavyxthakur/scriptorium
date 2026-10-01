/**
 * Unit: link safety and date formatting used when resumes are rendered.
 *
 * Resume links are user-written and shown to anyone on a public share link, so
 * the client (configs/links.js → toHref) and the server
 * (resumeController.js → safeUrl) must both refuse script URLs — including
 * the disguised forms browsers still execute, such as "java\tscript:".
 */
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { displayLink, toHref } from "../../client/src/configs/links.js";
import { formatMonth, normalizeResume } from "../../client/src/configs/resume.js";
import { safeUrl } from "../../server/controllers/resumeController.js";

// Payloads that a browser would treat as a script / non-web URL.
const HOSTILE = [
  "javascript:alert(1)",
  "JAVASCRIPT:alert(1)",
  "  javascript:alert(1)",
  "java\tscript:alert(1)",
  "java\nscript:alert(1)",
  "java\rscript:alert(1)",
  "\u0001javascript:alert(1)",
  "\u0000javascript:alert(1)",
  "jav\u001fascript:alert(1)",
  "javascript\t:alert(1)",
  "data:text/html,<script>alert(1)</script>",
  "DaTa:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==",
  "vbscript:msgbox(1)",
  "file:///C:/Windows/win.ini",
  "blob:https://example.test/1234",
];

describe("toHref (client) — hostile links", () => {
  for (const url of HOSTILE) {
    test(`blocks ${JSON.stringify(url)}`, () => {
      assert.equal(toHref(url), undefined);
    });
  }

  test("fuzz: 5,000 random disguises of javascript: are all blocked", () => {
    const junk = ["\t", "\n", "\r", " ", "\u0000", "\u0001", "\u0008", "\u000b", "\u000c", "\u001f", "\u007f"];
    let seed = 42;
    const rand = (n) => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) % n);
    for (let i = 0; i < 5000; i++) {
      let s = "";
      for (const ch of "javascript:") {
        while (rand(3) === 0) s += junk[rand(junk.length)];
        s += rand(2) ? ch.toUpperCase() : ch;
      }
      s += "alert(1)";
      assert.equal(toHref(s), undefined, `not blocked: ${JSON.stringify(s)}`);
      assert.equal(safeUrl(s), "", `server kept: ${JSON.stringify(s)}`);
    }
  });
});

describe("toHref (client) — ordinary links", () => {
  const cases = [
    ["linkedin.com/in/jane", "https://linkedin.com/in/jane"],
    ["https://jane.dev", "https://jane.dev"],
    ["http://jane.dev", "http://jane.dev"], // was rendered as "https://http://jane.dev"
    ["HTTPS://JANE.DEV/Work", "HTTPS://JANE.DEV/Work"],
    ["  github.com/jane  ", "https://github.com/jane"],
    ["//cdn.example.test/cv.pdf", "https://cdn.example.test/cv.pdf"],
    ["jane.dev:8080/portfolio", "https://jane.dev:8080/portfolio"],
    ["mailto:jane@example.test", "mailto:jane@example.test"],
    ["tel:+911234567890", "tel:+911234567890"],
  ];
  for (const [input, expected] of cases) {
    test(`${JSON.stringify(input)} → ${expected}`, () => assert.equal(toHref(input), expected));
  }

  test("empty, blank and non-string values give no link", () => {
    for (const v of ["", "   ", "\t\n", null, undefined, 42, {}, []]) assert.equal(toHref(v), undefined, JSON.stringify(v));
  });
});

describe("safeUrl (server) agrees with toHref (client)", () => {
  test("every hostile link is emptied by the server", () => {
    for (const url of HOSTILE) assert.equal(safeUrl(url), "", JSON.stringify(url));
  });

  test("ordinary links are stored unchanged", () => {
    for (const url of ["linkedin.com/in/jane", "http://jane.dev", "https://jane.dev", "mailto:a@b.co", "tel:+1", "jane.dev:8080", ""]) {
      assert.equal(safeUrl(url), url, JSON.stringify(url));
    }
  });

  test("for any input, a link the server keeps is one the client renders", () => {
    const inputs = [...HOSTILE, "linkedin.com/x", "http://a.b", "ftp://files.example.test", "localhost:3000", "a:b", "x"];
    for (const url of inputs) {
      if (safeUrl(url) !== "") assert.notEqual(toHref(url), undefined, `server keeps but client drops ${JSON.stringify(url)}`);
      if (toHref(url) === undefined && url.trim()) assert.equal(safeUrl(url), "", `client drops but server keeps ${JSON.stringify(url)}`);
    }
  });
});

describe("displayLink", () => {
  test("shows the short form of a link", () => {
    assert.equal(displayLink("https://linkedin.com/in/jane/"), "linkedin.com/in/jane");
    assert.equal(displayLink("HTTP://jane.dev"), "jane.dev");
    assert.equal(displayLink("  github.com/jane  "), "github.com/jane");
    assert.equal(displayLink(undefined), "");
  });
});

describe("formatMonth", () => {
  test("month values become 'Mon YYYY'", () => {
    assert.equal(formatMonth("2024-03"), "Mar 2024");
    assert.equal(formatMonth("1999-12"), "Dec 1999");
    assert.equal(formatMonth("2024-01"), "Jan 2024");
  });

  test("ISO dates (certification issue dates from the API) are not shifted by time zone", () => {
    assert.equal(formatMonth("2024-03-01T00:00:00.000Z"), "Mar 2024");
    assert.equal(formatMonth("2025-12-31T23:59:59.000Z"), "Dec 2025");
  });

  test("free-form dates are shown as typed — never 'Invalid Date'", () => {
    for (const v of ["2020", "Present", "Jan 2021", "Spring 2021", "2024-13", "2024-00", "20-04", "abcd-ef"]) {
      assert.equal(formatMonth(v), v);
    }
    assert.equal(formatMonth(2020), "2020");
  });

  test("empty values give an empty string", () => {
    for (const v of ["", null, undefined]) assert.equal(formatMonth(v), "");
  });
});

describe("normalizeResume", () => {
  test("fills every section a template reads, keeping other fields", () => {
    const r = normalizeResume({ _id: "abc", public: true });
    for (const key of ["experience", "education", "project", "skills", "certification"]) assert.deepEqual(r[key], [], key);
    assert.deepEqual(r.personal_info, {});
    assert.equal(r.title, "Untitled Resume");
    assert.equal(r.template, "classic");
    assert.match(r.accent_color, /^#[0-9a-f]{6}$/i);
    assert.equal(r._id, "abc");
    assert.equal(r.public, true);
  });
});
