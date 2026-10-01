/**
 * Cross-cutting behaviour: routing, headers, CORS, concurrency, and the
 * validation/authorisation paths of AI routes that return BEFORE any
 * provider call (no AI key is configured and none must be used).
 */
import { test, describe, after } from "node:test";
import assert from "node:assert/strict";
import { call, newUser, newResume, closeDb, db, oid, API } from "../helpers/api.mjs";
import { assertJson } from "../helpers/assertions.mjs";

after(closeDb);

describe("routing & headers", () => {
  test("unknown route under /api → JSON 404", async () => {
    for (const [method, path] of [
      ["GET", "/api/does-not-exist"],
      ["POST", "/api/users/nope"],
      ["GET", "/api/resumes/create"], // wrong method on a known path
      ["DELETE", "/api/users/data"],
    ]) {
      const res = await call(method, path);
      assert.equal(res.status, 404, `${method} ${path} → ${res.status}`);
      assertJson(res, `${method} ${path}`);
    }
  });

  test("[low] X-Powered-By header is not sent (information disclosure)", async () => {
    const res = await call("GET", "/api/health");
    assert.equal(res.headers.get("x-powered-by"), null, `X-Powered-By: ${res.headers.get("x-powered-by")}`);
  });

  test("(diagnostic) CORS preflight from an arbitrary origin", async (t) => {
    const res = await fetch(`${API}/api/resumes/create`, {
      method: "OPTIONS",
      headers: {
        Origin: "https://evil.example",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "authorization,content-type",
      },
    });
    const acao = res.headers.get("access-control-allow-origin");
    t.diagnostic(
      `preflight ${res.status}; Access-Control-Allow-Origin: ${acao}; Allow-Headers: ${res.headers.get("access-control-allow-headers")}; Allow-Credentials: ${res.headers.get("access-control-allow-credentials")}`
    );
    if (acao === "*" || acao === "https://evil.example") {
      t.diagnostic("LOW: CORS reflects any origin (CORS_ORIGIN unset). Token is a header, not a cookie, so impact is limited.");
    }
    assert.ok(res.status < 500);
  });
});

describe("concurrency", () => {
  test("20 parallel updates of different fields on one resume: all 200 and final doc consistent", { timeout: 60_000 }, async () => {
    const u = await newUser();
    const r = await newResume(u.token, "Concurrent");
    // Partial personal_info updates must only touch the field sent, so concurrent
    // saves of different contact fields don't overwrite each other.
    const updates = [
      { title: "T-final" },
      { professional_summary: "summary-final" },
      { template: "modern" },
      { accent_color: "#123456" },
      { font_family: "merriweather" },
      { skills: ["a", "b", "c"] },
      { public: true },
      { personal_info: { full_name: "Name" } },
      { personal_info: { email: "e@example.test" } },
      { personal_info: { phone: "123" } },
      { personal_info: { location: "Loc" } },
      { personal_info: { linkedin: "li" } },
      { personal_info: { github: "gh" } },
      { personal_info: { website: "web" } },
      { personal_info: { profession: "Prof" } },
      { experience: [{ company: "C", position: "P" }] },
      { project: [{ name: "Proj" }] },
      { education: [{ institution: "Uni" }] },
      { certification: [{ certificate_name: "Cert" }] },
      { professional_summary: "summary-final" },
    ];
    const results = await Promise.all(
      updates.map((resumeData) => call("PUT", "/api/resumes/update", { token: u.token, body: { resumeId: r._id, resumeData } }))
    );
    assert.deepEqual(results.map((x) => x.status), updates.map(() => 200), results.find((x) => x.status !== 200)?.text);
    const doc = await (await db()).collection("resumes").findOne({ _id: oid(r._id) });
    assert.equal(doc.title, "T-final");
    assert.equal(doc.professional_summary, "summary-final");
    assert.equal(doc.template, "modern");
    assert.equal(doc.accent_color, "#123456");
    assert.equal(doc.font_family, "merriweather");
    assert.deepEqual(doc.skills, ["a", "b", "c"]);
    assert.equal(doc.public, true);
    assert.deepEqual(
      { ...doc.personal_info },
      { image: "", full_name: "Name", email: "e@example.test", phone: "123", location: "Loc", linkedin: "li", github: "gh", website: "web", profession: "Prof" }
    );
    assert.equal(doc.experience[0].company, "C");
    assert.equal(doc.project[0].name, "Proj");
    assert.equal(doc.education[0].institution, "Uni");
    assert.equal(doc.certification[0].certificate_name, "Cert");
    assert.equal(doc.userId.toString(), u.user._id);
  });

  test("20 parallel creates by one user all succeed and are all listed", { timeout: 60_000 }, async () => {
    const u = await newUser();
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) => call("POST", "/api/resumes/create", { token: u.token, body: { title: `P${i}` } }))
    );
    assert.ok(results.every((r) => r.status === 201));
    const list = await call("GET", "/api/users/resumes", { token: u.token });
    assert.equal(list.body.resumes.length, 20);
  });
});

// Verified in server/controllers/aiController.js: every case below returns
// before getAI() is called, so no provider request is ever attempted.
describe("AI routes: auth & validation paths only (no provider calls)", () => {
  test("POST /api/ai/analyze without token → 401", async () => {
    const res = await call("POST", "/api/ai/analyze", { body: { resumeId: oid().toString() } });
    assert.equal(res.status, 401, res.text);
  });

  test("analyze with token but missing resumeId → 400", async () => {
    const u = await newUser();
    const res = await call("POST", "/api/ai/analyze", { token: u.token, body: {} });
    assert.equal(res.status, 400, res.text);
    assertJson(res);
  });

  test("analyze with malformed resumeId → 404", async () => {
    const u = await newUser();
    const res = await call("POST", "/api/ai/analyze", { token: u.token, body: { resumeId: "abc" } });
    assert.equal(res.status, 404, res.text);
  });

  test("analyze another user's resume → 404 (no data disclosed)", async () => {
    const a = await newUser();
    const b = await newUser();
    const r = await newResume(a.token, "A private");
    const res = await call("POST", "/api/ai/analyze", { token: b.token, body: { resumeId: r._id } });
    assert.equal(res.status, 404, res.text);
    assert.equal(res.body.analysis, undefined);
  });

  test("analyze with resumeId as an operator object → 404/400, never reaches the provider", async () => {
    const u = await newUser();
    const res = await call("POST", "/api/ai/analyze", { token: u.token, body: { resumeId: { $ne: null } } });
    assert.ok([400, 404].includes(res.status), res.text);
    assert.doesNotMatch(res.body?.message || "", /AI features are not configured/i, "request reached the AI provider stage");
  });

  test("enhance-job-desc without userContent → 400", async () => {
    const u = await newUser();
    const res = await call("POST", "/api/ai/enhance-job-desc", { token: u.token, body: {} });
    assert.equal(res.status, 400, res.text);
  });

  test("[low] enhance-pro-sum without userContent → 400 (validation error, not 404)", async () => {
    const u = await newUser();
    const res = await call("POST", "/api/ai/enhance-pro-sum", { token: u.token, body: {} });
    assert.equal(res.status, 400, `missing field returned ${res.status} "${res.body?.message}"`);
  });

  test("upload-resume without resumeText → 400", async () => {
    const u = await newUser();
    const res = await call("POST", "/api/ai/upload-resume", { token: u.token, body: { title: "x" } });
    assert.equal(res.status, 400, res.text);
  });
});
