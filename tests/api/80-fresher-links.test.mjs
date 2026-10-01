/**
 * API: resume type (standard / fresher), extra links and achievements —
 * creation defaults, validation, link safety, limits, duplication and the
 * public view.
 */
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { call, newResume, newUser } from "../helpers/api.mjs";
import { assertCleanMessage } from "../helpers/assertions.mjs";

const update = (token, resumeId, resumeData) => call("PUT", "/api/resumes/update", { token, body: { resumeId, resumeData } });
const create = (token, body) => call("POST", "/api/resumes/create", { token, body });

describe("resume type", () => {
  test("new resumes are standard on the classic template by default", async () => {
    const user = await newUser();
    const res = await create(user.token, { title: "Default" });
    assert.equal(res.status, 201);
    assert.equal(res.body.resume.resume_type, "standard");
    assert.equal(res.body.resume.template, "classic");
  });

  test("a fresher resume starts on the Graduate template", async () => {
    const user = await newUser();
    const res = await create(user.token, { title: "Campus", resume_type: "fresher" });
    assert.equal(res.status, 201);
    assert.equal(res.body.resume.resume_type, "fresher");
    assert.equal(res.body.resume.template, "graduate");
  });

  test("unknown or malformed types are rejected on create and update", async () => {
    const user = await newUser();
    for (const resume_type of ["pro", "FRESHER", "", 1, { $ne: "x" }, ["fresher"]]) {
      const res = await create(user.token, { title: "Bad", resume_type });
      assert.equal(res.status, 400, `${JSON.stringify(resume_type)} → ${res.status}`);
      assertCleanMessage(res);
    }
    // null on create means "not given": a standard resume.
    const unset = await create(user.token, { title: "Unset", resume_type: null });
    assert.equal(unset.status, 201);
    assert.equal(unset.body.resume.resume_type, "standard");
    const resume = await newResume(user.token);
    assert.equal((await update(user.token, resume._id, { resume_type: "senior" })).status, 400);
    const ok = await update(user.token, resume._id, { resume_type: "fresher" });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.resume.resume_type, "fresher");
    assert.equal(ok.body.resume.template, "classic", "changing the type later doesn't change the design");
  });
});

describe("extra links", () => {
  test("links are stored with label and URL; unsafe or empty ones are dropped entirely", async () => {
    const user = await newUser();
    const resume = await newResume(user.token);
    const res = await update(user.token, resume._id, {
      links: [
        { label: "Portfolio", url: "priya.dev" },
        { label: "Trap", url: "java\tscript:alert(1)" },
        { label: "Data", url: "data:text/html,<b>x</b>" },
        { label: "Empty", url: "" },
        { label: "", url: "https://leetcode.com/u/priya" },
        { url: "mailto:priya@example.test" },
      ],
    });
    assert.equal(res.status, 200, res.text);
    assert.deepEqual(
      res.body.resume.links.map((link) => link.url),
      ["priya.dev", "https://leetcode.com/u/priya", "mailto:priya@example.test"],
    );
    assert.equal(res.body.resume.links[0].label, "Portfolio");
  });

  test("wrong shapes and too many links → 400", async () => {
    const user = await newUser();
    const resume = await newResume(user.token);
    for (const links of ["priya.dev", { url: "x" }, ["priya.dev"], [{ label: 5, url: "x.dev" }], [{ url: { $gt: "" } }], [null]]) {
      const res = await update(user.token, resume._id, { links });
      assert.equal(res.status, 400, `${JSON.stringify(links)} → ${res.status}`);
    }
    const tooMany = Array.from({ length: 21 }, (_, i) => ({ label: `L${i}`, url: `site${i}.dev` }));
    assert.equal((await update(user.token, resume._id, { links: tooMany })).status, 400);
    assert.equal((await update(user.token, resume._id, { links: tooMany.slice(0, 20) })).status, 200, "20 is allowed");
  });

  test("links and achievements are public on a shared resume and copied by duplicate (with new ids)", async () => {
    const user = await newUser();
    const resume = await newResume(user.token, "Shared", {
      public: true,
      resume_type: "fresher",
      links: [{ label: "Portfolio", url: "priya.dev" }],
      achievements: ["Hackathon winner"],
    });
    const pub = await call("GET", `/api/resumes/public/${resume._id}`);
    assert.equal(pub.status, 200);
    assert.equal(pub.body.resume.links[0].url, "priya.dev");
    assert.deepEqual(pub.body.resume.achievements, ["Hackathon winner"]);
    assert.equal(pub.body.resume.resume_type, "fresher");

    const copy = await call("POST", `/api/resumes/duplicate/${resume._id}`, { token: user.token });
    assert.equal(copy.status, 201);
    assert.equal(copy.body.resume.resume_type, "fresher");
    assert.deepEqual(copy.body.resume.achievements, ["Hackathon winner"]);
    assert.equal(copy.body.resume.links[0].url, "priya.dev");
    assert.notEqual(copy.body.resume.links[0]._id, resume.links[0]._id, "link entries get fresh ids");
  });
});

describe("achievements", () => {
  test("trimmed, blanks dropped, order and duplicates kept as typed", async () => {
    const user = await newUser();
    const resume = await newResume(user.token);
    const res = await update(user.token, resume._id, { achievements: ["  Rank 1  ", "", "   ", "NSS volunteer", "NSS volunteer"] });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.resume.achievements, ["Rank 1", "NSS volunteer", "NSS volunteer"]);
  });

  test("wrong types and more than 50 → 400; text with HTML is stored as plain text", async () => {
    const user = await newUser();
    const resume = await newResume(user.token);
    for (const achievements of ["Rank 1", [1], [{ text: "x" }], [null], { 0: "x" }]) {
      assert.equal((await update(user.token, resume._id, { achievements })).status, 400, JSON.stringify(achievements));
    }
    assert.equal((await update(user.token, resume._id, { achievements: Array(51).fill("x") })).status, 400);
    const html = await update(user.token, resume._id, { achievements: ["<script>alert(1)</script>"] });
    assert.deepEqual(html.body.resume.achievements, ["<script>alert(1)</script>"], "stored verbatim; React shows it as text");
  });
});

describe("AI with resume type (validation only, no provider)", () => {
  test("enhance-pro-sum accepts resumeType and still explains the missing key", async () => {
    const user = await newUser();
    const res = await call("POST", "/api/ai/enhance-pro-sum", { token: user.token, body: { userContent: "Student", resumeType: "fresher" } });
    assert.equal(res.status, 503);
    assert.match(res.body.message, /GROQ_API_KEY/);
  });
});
