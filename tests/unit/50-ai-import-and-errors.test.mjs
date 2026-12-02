/**
 * Unit: server-side handling of AI output and of infrastructure errors.
 *
 * - coerceImportedResume: the PDF-import JSON from the model is loose (lists
 *   where text belongs, grouped skills, junk values); it must always become
 *   content that buildResumeUpdate accepts.
 * - cleanEnhancedText: lead-in lines and wrapping quotes are removed.
 * - sanitizeAnalysis: odd score formats and section_scores as an object map.
 * - aiErrorMessage: friendly messages; configuration details only outside production.
 * - errorHandler: an unreachable database is a 503, not a 500.
 */
import { afterEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { cleanEnhancedText, coerceImportedResume, sanitizeAnalysis } from "../../server/controllers/aiController.js";
import { buildResumeUpdate } from "../../server/controllers/resumeController.js";
import { AI_INVALID_RESULT, AI_TIMEOUT, AI_UNAVAILABLE, aiErrorMessage, getAI } from "../../server/configs/ai.js";
import { getImageKit, PHOTO_UNAVAILABLE } from "../../server/configs/imageKit.js";
import { errorHandler } from "../../server/middlewares/errorHandler.js";

const USER = "507f1f77bcf86cd799439011";

describe("coerceImportedResume (PDF import)", () => {
  test("a description given as a list of bullets becomes newline-joined text", () => {
    const out = coerceImportedResume({
      experience: [{ company: "Acme", position: "Engineer", description: ["Built X", "Shipped Y", 3] }],
      project: [{ name: "App", description: ["One", "Two"] }],
      professional_summary: ["Line one", "Line two"],
    });
    assert.equal(out.experience[0].description, "Built X\nShipped Y\n3");
    assert.equal(out.project[0].description, "One\nTwo");
    assert.equal(out.professional_summary, "Line one\nLine two");
  });

  test("object-shaped and comma-separated skills are flattened into one list", () => {
    assert.deepEqual(coerceImportedResume({ skills: { Languages: ["Java", "Python"], Tools: "Git, Docker" } }).skills, [
      "Java",
      "Python",
      "Git",
      "Docker",
    ]);
    assert.deepEqual(coerceImportedResume({ skills: "SQL, Excel\nTableau" }).skills, ["SQL", "Excel", "Tableau"]);
    assert.deepEqual(
      coerceImportedResume({ skills: [{ category: "Frontend", items: ["React", "CSS"] }, { name: "Node.js" }, "Go", null, true] }).skills,
      ["React", "CSS", "Node.js", "Go"],
    );
  });

  test("junk values are dropped instead of failing the import", async () => {
    const out = coerceImportedResume({
      experience: [null, "junk", 42, { company: { nested: true } }, { company: "Real", is_current: "true", start_date: 2022 }],
      education: { institution: "Single object", gpa: 9.1 },
      certification: [{ certificate_name: "AWS", issue_date: "sometime in spring" }, { certificate_name: "GCP", issue_date: "2024-03-15" }],
      personal_info: { full_name: ["Jane", "Doe"], location: ["Pune", "India"], email: { primary: "x" }, image: "https://evil.example/x.png" },
      achievements: [{ title: "Hackathon winner", year: 2024 }, "Dean's list", null],
      links: ["github.com/jane", { label: "Blog", url: "https://jane.dev" }, { label: "No url" }, 5],
      folderId: USER,
      userId: USER,
      public: true,
      template: "evil",
    });
    assert.deepEqual(out.experience, [{ company: "Real", start_date: "2022", is_current: true }]);
    assert.deepEqual(out.education, [{ institution: "Single object", gpa: "9.1" }]);
    assert.deepEqual(out.certification, [{ certificate_name: "AWS" }, { certificate_name: "GCP", issue_date: "2024-03-15" }]);
    assert.deepEqual(out.personal_info, { full_name: "Jane Doe", email: "", location: "Pune, India" });
    assert.deepEqual(out.achievements, ["Hackathon winner — 2024", "Dean's list"]);
    assert.deepEqual(out.links, [
      { label: "github.com", url: "github.com/jane" },
      { label: "Blog", url: "https://jane.dev" },
    ]);
    for (const key of ["folderId", "userId", "public", "template"]) assert.equal(key in out, false, `${key} must not be imported`);

    // Whatever came in, the result passes the normal save sanitiser.
    await buildResumeUpdate(out, USER);
  });

  test("list caps are respected so a long resume still imports", async () => {
    const out = coerceImportedResume({
      achievements: Array.from({ length: 80 }, (_, i) => `Award ${i}`),
      links: Array.from({ length: 30 }, (_, i) => `https://example.test/${i}`),
    });
    assert.equal(out.achievements.length, 50);
    assert.equal(out.links.length, 20);
    await buildResumeUpdate(out, USER);
  });

  test("non-object input and null sections give empty content", async () => {
    for (const raw of [null, "text", [], 5]) assert.deepEqual(coerceImportedResume(raw), {});
    const out = coerceImportedResume({ skills: null, experience: null, personal_info: null });
    assert.deepEqual(out, {});
  });
});

describe("cleanEnhancedText", () => {
  test("removes a lead-in line and one pair of surrounding quotes", () => {
    assert.equal(cleanEnhancedText('Here is the enhanced summary:\n\n"Engineer with 5 years of experience."'), "Engineer with 5 years of experience.");
    assert.equal(cleanEnhancedText("Here's a more ATS-friendly version:\nLed a team of 4."), "Led a team of 4.");
    assert.equal(cleanEnhancedText("Sure! Here is the rewrite:\n“Built the billing system.”"), "Built the billing system.");
    assert.equal(cleanEnhancedText("'Shipped weekly releases.'"), "Shipped weekly releases.");
  });

  test("leaves ordinary text alone", () => {
    for (const text of [
      "Engineer with 5 years of experience.",
      '"Fast" and "reliable" are words I live by.',
      "Here is where I learned React: at Acme.",
      'Known as the "fixer" on my team',
    ]) {
      assert.equal(cleanEnhancedText(text), text);
    }
  });
});

describe("sanitizeAnalysis scores", () => {
  const resume = { professional_summary: "", experience: [], project: [] };

  test('"85/100", "85%" and numeric strings count by their leading number', () => {
    assert.equal(sanitizeAnalysis({ score: "85/100" }, resume, false).score, 85);
    assert.equal(sanitizeAnalysis({ score: "72%" }, resume, false).score, 72);
    assert.equal(sanitizeAnalysis({ score: " 64.6 " }, resume, false).score, 65);
    assert.equal(sanitizeAnalysis({ score: 140 }, resume, false).score, 100);
    assert.equal(sanitizeAnalysis({ score: 50, job_match: "90/100" }, resume, true).job_match, 90);
  });

  test("section_scores may be an object map", () => {
    const { section_scores } = sanitizeAnalysis(
      { score: 70, section_scores: { experience: "80/100", Skills: { score: 60, comment: "Add tools" }, unknown: 10 } },
      resume,
      false,
    );
    assert.deepEqual(section_scores, [
      { section: "experience", score: 80, comment: "" },
      { section: "skills", score: 60, comment: "Add tools" },
    ]);
  });

  test("a missing overall score falls back to the average section score (0 without sections)", () => {
    const withSections = sanitizeAnalysis({ section_scores: [{ section: "skills", score: 60 }, { section: "summary", score: 81 }] }, resume, false);
    assert.equal(withSections.score, 71);
    assert.equal(sanitizeAnalysis({ score: "n/a" }, resume, false).score, 0);
    assert.equal(sanitizeAnalysis({}, resume, false).score, 0);
  });
});

describe("AI and photo configuration messages", () => {
  const saved = { NODE_ENV: process.env.NODE_ENV, VERCEL_ENV: process.env.VERCEL_ENV, GROQ: process.env.GROQ_API_KEY, IK: process.env.IMAGEKIT_PRIVATE_KEY };
  const originalError = console.error;
  afterEach(() => {
    for (const [name, value] of [["NODE_ENV", saved.NODE_ENV], ["VERCEL_ENV", saved.VERCEL_ENV], ["GROQ_API_KEY", saved.GROQ], ["IMAGEKIT_PRIVATE_KEY", saved.IK]]) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    console.error = originalError;
  });
  const err = (status, extra = {}) => ({ status, error: { error: { message: "detail", ...extra } } });
  const production = () => {
    process.env.NODE_ENV = "production";
    const logged = [];
    console.error = (...args) => logged.push(args.join(" "));
    return logged;
  };
  const thrownMessage = (fn) => {
    try {
      fn();
    } catch (error) {
      return error.message;
    }
    return null;
  };

  test("timeouts, invalid JSON, oversized context and connection errors get friendly messages", () => {
    assert.equal(aiErrorMessage({ message: "Request timed out." }), AI_TIMEOUT);
    assert.equal(aiErrorMessage(err(400, { code: "json_validate_failed" })), AI_INVALID_RESULT);
    assert.match(aiErrorMessage(err(400, { code: "context_length_exceeded" })), /too much text/i);
    assert.match(aiErrorMessage({ message: "Connection error." }), /Could not reach/);
  });

  test("in production, configuration details are logged, not shown", () => {
    const logged = production();
    for (const e of [err(401), err(400, { code: "invalid_api_key" }), err(403), err(404), err(400, { code: "model_decommissioned" })]) {
      assert.equal(aiErrorMessage(e), AI_UNAVAILABLE);
    }
    assert.doesNotMatch(aiErrorMessage({ message: "fetch failed" }), /GROQ|BASE_URL/);
    assert.doesNotMatch(aiErrorMessage(err(418)), /detail/, "raw provider text is not shown in production");
    assert.ok(logged.some((line) => /GROQ_API_KEY/.test(line)), "the detail should be logged for the developer");

    delete process.env.GROQ_API_KEY;
    assert.equal(thrownMessage(getAI), AI_UNAVAILABLE);
    delete process.env.IMAGEKIT_PRIVATE_KEY;
    assert.equal(thrownMessage(getImageKit), PHOTO_UNAVAILABLE);
  });

  test("outside production the messages say what to fix", () => {
    delete process.env.NODE_ENV;
    delete process.env.VERCEL_ENV;
    delete process.env.GROQ_API_KEY;
    delete process.env.IMAGEKIT_PRIVATE_KEY;
    assert.match(thrownMessage(getAI), /GROQ_API_KEY/);
    assert.match(thrownMessage(getImageKit), /IMAGEKIT_PRIVATE_KEY/);
  });
});

describe("errorHandler: database unavailable", () => {
  const run = (err) => {
    const res = {
      statusCode: 0,
      body: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(body) {
        this.body = body;
        return this;
      },
    };
    const originalError = console.error;
    console.error = () => {};
    try {
      errorHandler(err, { method: "GET", originalUrl: "/api/x" }, res, () => {});
    } finally {
      console.error = originalError;
    }
    return res;
  };

  test("server selection, network and buffering timeouts → 503 with a friendly message", () => {
    const named = (name, message = "boom") => Object.assign(new Error(message), { name });
    for (const err of [
      named("MongooseServerSelectionError"),
      named("MongoServerSelectionError"),
      named("MongoNetworkError"),
      new Error("Operation `resumes.findOne()` buffering timed out after 10000ms"),
    ]) {
      const res = run(err);
      assert.equal(res.statusCode, 503, err.name);
      assert.deepEqual(res.body, { message: "Database unavailable. Please try again shortly." });
    }
  });

  test("other errors are still a generic 500", () => {
    const res = run(new Error("something internal"));
    assert.equal(res.statusCode, 500);
    assert.doesNotMatch(res.body.message, /internal/);
  });
});
