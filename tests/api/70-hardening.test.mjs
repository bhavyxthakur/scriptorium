/**
 * API: hardening — forged and odd tokens, prototype pollution, hostile links,
 * extreme payloads, regex characters in folder names, rate limits, response
 * headers and HTTP method mismatches.
 */
import { after, describe, test } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { API, call, closeDb, db, newFolder, newResume, newUser, oid, signToken } from "../helpers/api.mjs";
import { assertCleanMessage, assertJson } from "../helpers/assertions.mjs";

after(closeDb);

const update = (token, resumeId, resumeData) => call("PUT", "/api/resumes/update", { token, body: { resumeId, resumeData } });

describe("tokens", () => {
  test('an unsigned token (alg "none") is rejected', async () => {
    const user = await newUser();
    const none = jwt.sign({ userId: user.user._id }, null, { algorithm: "none" });
    const res = await call("GET", "/api/users/data", { token: none });
    assert.equal(res.status, 401);
    assertJson(res);
  });

  test("a token signed with a different secret is rejected", async () => {
    const user = await newUser();
    const res = await call("GET", "/api/users/data", { token: signToken({ userId: user.user._id }, { expiresIn: "1h" }, "guessed-secret") });
    assert.equal(res.status, 401);
  });

  test("an expired token is rejected", async () => {
    const user = await newUser();
    const expired = signToken({ userId: user.user._id, exp: Math.floor(Date.now() / 1000) - 60 }, {});
    assert.equal((await call("GET", "/api/users/data", { token: expired })).status, 401);
  });

  test("validly signed tokens with odd userIds → 401, never 500", async () => {
    for (const userId of ["aaaaaaaaaaaa", "not-an-id", 12345, { $gt: "" }, ["x"], null, "", "507f1f77bcf86cd799439011"]) {
      const res = await call("GET", "/api/users/data", { token: signToken({ userId }) });
      assert.equal(res.status, 401, `userId ${JSON.stringify(userId)} → ${res.status} ${res.text}`);
      assertCleanMessage(res);
    }
  });

  test("Authorization header variants: lowercase bearer and extra spaces work; empty Bearer does not", async () => {
    const user = await newUser();
    assert.equal((await call("GET", "/api/users/data", { headers: { Authorization: `bearer ${user.token}` } })).status, 200);
    assert.equal((await call("GET", "/api/users/data", { headers: { Authorization: `Bearer     ${user.token}  ` } })).status, 200);
    for (const header of ["Bearer", "Bearer ", "   ", "Basic dXNlcjpwYXNz"]) {
      assert.equal((await call("GET", "/api/users/data", { headers: { Authorization: header } })).status, 401, JSON.stringify(header));
    }
  });
});

describe("prototype pollution", () => {
  test("__proto__ in a sign-up body cannot add fields to the account", async () => {
    const email = `proto.${Date.now()}@example.test`;
    const res = await call("POST", "/api/users/register", {
      raw: `{"name":"Proto","email":"${email}","password":"Passw0rd!","__proto__":{"isAdmin":true,"role":"admin"},"constructor":{"prototype":{"isAdmin":true}}}`,
      headers: { "Content-Type": "application/json" },
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.user.isAdmin, undefined);
    assert.equal(res.body.user.role, undefined);
    const stored = await (await db()).collection("users").findOne({ email });
    assert.equal(stored.isAdmin, undefined);
  });

  test("__proto__ in resumeData cannot make a resume public or change its owner", async () => {
    const user = await newUser();
    const resume = await newResume(user.token);
    const res = await call("PUT", "/api/resumes/update", {
      token: user.token,
      raw: `{"resumeId":"${resume._id}","resumeData":{"__proto__":{"public":true,"userId":"507f1f77bcf86cd799439011"},"title":"Still private"}}`,
      headers: { "Content-Type": "application/json" },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.resume.public, false);
    assert.equal(res.body.resume.userId, user.user._id);
    assert.equal((await call("GET", `/api/resumes/public/${resume._id}`)).status, 404);
  });
});

describe("hostile links are emptied before saving", () => {
  test("disguised script URLs in every link field", async () => {
    const user = await newUser();
    const resume = await newResume(user.token);
    const hostile = ["java\tscript:alert(1)", "\u0001javascript:alert(1)", " JAVASCRIPT:alert(1)", "data:text/html,<b>x</b>", "vbscript:x", "file:///etc/passwd"];
    for (const bad of hostile) {
      const res = await update(user.token, resume._id, {
        personal_info: { linkedin: bad, github: bad, website: bad },
        project: [{ name: "P", link: bad }],
        certification: [{ certificate_name: "C", credential_url: bad }],
      });
      assert.equal(res.status, 200, res.text);
      const r = res.body.resume;
      for (const value of [r.personal_info.linkedin, r.personal_info.github, r.personal_info.website, r.project[0].link, r.certification[0].credential_url]) {
        assert.equal(value, "", `${JSON.stringify(bad)} was stored`);
      }
    }
  });

  test("ordinary links are stored exactly as typed", async () => {
    const user = await newUser();
    const resume = await newResume(user.token);
    const links = { linkedin: "linkedin.com/in/jane", github: "http://github.com/jane", website: "jane.dev:8080/work" };
    const res = await update(user.token, resume._id, { personal_info: links, project: [{ link: "mailto:jane@example.test" }] });
    assert.equal(res.status, 200);
    for (const [key, value] of Object.entries(links)) assert.equal(res.body.resume.personal_info[key], value);
    assert.equal(res.body.resume.project[0].link, "mailto:jane@example.test");
  });
});

describe("extreme payloads", () => {
  test("a 100,000-level nested body → clean 400/413 JSON, and the server keeps working", async () => {
    const user = await newUser();
    const resume = await newResume(user.token);
    const depth = 100_000;
    const raw = `{"resumeId":"${resume._id}","resumeData":{"extra":${'{"n":'.repeat(depth)}{"$where":"1"}${"}".repeat(depth)}}}`;
    const res = await call("PUT", "/api/resumes/update", { token: user.token, raw, headers: { "Content-Type": "application/json" } });
    assert.ok([400, 413].includes(res.status), `got ${res.status}: ${res.text.slice(0, 200)}`);
    assertJson(res);
    assertCleanMessage(res);
    assert.equal((await call("GET", "/api/health")).status, 200, "server still up");
  });

  test("deep arrays inside a section are rejected, not crashed on", async () => {
    const user = await newUser();
    const resume = await newResume(user.token);
    const raw = `{"resumeId":"${resume._id}","resumeData":{"experience":${"[".repeat(50_000)}${"]".repeat(50_000)}}}`;
    const res = await call("PUT", "/api/resumes/update", { token: user.token, raw, headers: { "Content-Type": "application/json" } });
    assert.equal(res.status, 400, res.text.slice(0, 200));
  });

  test("unicode survives a full round trip (emoji, RTL, CJK, combining marks)", async () => {
    const user = await newUser();
    const text = "Développeuse 👩🏽‍💻 — مهندسة · 工程师 · é";
    const resume = await newResume(user.token, text, { professional_summary: text, skills: ["日本語", "العربية", "😀"] });
    const res = await call("GET", `/api/resumes/get/${resume._id}`, { token: user.token });
    assert.equal(res.body.resume.title, text);
    assert.equal(res.body.resume.professional_summary, text);
    assert.deepEqual(res.body.resume.skills, ["日本語", "العربية", "😀"]);
  });

  test("duplicating a resume with a 120-character title keeps the copy within the limit", async () => {
    const user = await newUser();
    const resume = await newResume(user.token, "T".repeat(120));
    const res = await call("POST", `/api/resumes/duplicate/${resume._id}`, { token: user.token });
    assert.equal(res.status, 201, res.text);
    assert.ok(res.body.resume.title.length <= 120);
  });

  test("10 parallel duplicates create 10 separate copies", async () => {
    const user = await newUser();
    const resume = await newResume(user.token, "Original");
    const results = await Promise.all(Array.from({ length: 10 }, () => call("POST", `/api/resumes/duplicate/${resume._id}`, { token: user.token })));
    assert.ok(results.every((r) => r.status === 201));
    assert.equal(new Set(results.map((r) => r.body.resume._id)).size, 10);
    const list = (await call("GET", "/api/users/resumes", { token: user.token })).body.resumes;
    assert.equal(list.length, 11);
  });

  test("certification dates: invalid month rejected, valid month stored as a date", async () => {
    const user = await newUser();
    const resume = await newResume(user.token);
    assert.equal((await update(user.token, resume._id, { certification: [{ issue_date: "2024-13" }] })).status, 400);
    const ok = await update(user.token, resume._id, { certification: [{ issue_date: "2024-03" }] });
    assert.equal(ok.status, 200);
    assert.match(ok.body.resume.certification[0].issue_date, /^2024-03-01T/);
  });
});

describe("folder names with special characters", () => {
  test("regex characters are matched literally in the duplicate check", async () => {
    const user = await newUser();
    for (const name of [".*", "(", "[a-z]+", "C++", "a|b", "^start$", "\\d"]) {
      const res = await call("POST", "/api/folders", { token: user.token, body: { name } });
      assert.equal(res.status, 201, `${name}: ${res.status} ${res.text}`);
    }
    // ".*" must not count as a clash with every other name.
    assert.equal((await call("POST", "/api/folders", { token: user.token, body: { name: "Anything" } })).status, 201);
    assert.equal((await call("POST", "/api/folders", { token: user.token, body: { name: "c++" } })).status, 409, "case-insensitive clash");
  });

  test("renaming: changing only the case of a folder's own name is allowed; taking another's name is not", async () => {
    const user = await newUser();
    const work = await newFolder(user.token, "work");
    await newFolder(user.token, "Personal");
    assert.equal((await call("PUT", `/api/folders/${work._id}`, { token: user.token, body: { name: "Work" } })).status, 200);
    assert.equal((await call("PUT", `/api/folders/${work._id}`, { token: user.token, body: { name: "PERSONAL" } })).status, 409);
  });
});

describe("rate limits", () => {
  test("successful log-ins are never rate limited (15 in a row)", async () => {
    const user = await newUser();
    for (let i = 0; i < 15; i++) {
      const res = await call("POST", "/api/users/login", { body: { email: user.email, password: user.password } });
      assert.equal(res.status, 200, `attempt ${i + 1}: ${res.status}`);
    }
  });

  test("failed attempts on one account do not lock out another account", async () => {
    const victim = await newUser();
    const other = await newUser();
    for (let i = 0; i < 12; i++) await call("POST", "/api/users/login", { body: { email: victim.email, password: "wrong" } });
    const locked = await call("POST", "/api/users/login", { body: { email: victim.email, password: "wrong" } });
    assert.equal(locked.status, 429);
    assertJson(locked);
    assert.match(locked.body.message, /Too many failed log-in attempts/);
    assert.equal((await call("POST", "/api/users/login", { body: { email: other.email, password: other.password } })).status, 200);
  });

  test("AI endpoints are limited per user (31st call in 10 minutes → 429 JSON)", async () => {
    const user = await newUser();
    const statuses = [];
    for (let i = 0; i < 31; i++) {
      statuses.push((await call("POST", "/api/ai/enhance-pro-sum", { token: user.token, body: { userContent: "x" } })).status);
    }
    assert.ok(statuses.slice(0, 30).every((s) => s !== 429), `limited too early: ${statuses.join(",")}`);
    assert.equal(statuses[30], 429);
    // A different user is unaffected.
    const fresh = await newUser();
    assert.notEqual((await call("POST", "/api/ai/enhance-pro-sum", { token: fresh.token, body: { userContent: "x" } })).status, 429);
  });

  test("analyze with a numeric or object resumeId → 404/400 JSON, never a crash", async () => {
    const user = await newUser();
    for (const resumeId of [12345, 0.5, true, ["507f1f77bcf86cd799439011"]]) {
      const res = await call("POST", "/api/ai/analyze", { token: user.token, body: { resumeId } });
      assert.ok([400, 404].includes(res.status), `${JSON.stringify(resumeId)} → ${res.status} ${res.text}`);
      assertCleanMessage(res);
    }
  });

  test("without an AI key the AI endpoints explain the problem (503 JSON)", async () => {
    const user = await newUser();
    const res = await call("POST", "/api/ai/enhance-pro-sum", { token: user.token, body: { userContent: "I build web apps." } });
    assert.equal(res.status, 503);
    assert.match(res.body.message, /GROQ_API_KEY/);
  });
});

describe("headers and methods", () => {
  test("API responses tell browsers not to guess content types (nosniff)", async () => {
    for (const path of ["/api/health", "/api/users/data", "/api/nope"]) {
      const res = await fetch(API + path);
      assert.equal(res.headers.get("x-content-type-options"), "nosniff", path);
    }
  });

  test("wrong HTTP methods get a JSON 404, not an HTML page", async () => {
    for (const [method, path] of [["GET", "/api/users/login"], ["DELETE", "/api/folders"], ["PATCH", "/api/resumes/update"], ["GET", "/api/ai/analyze"]]) {
      const res = await call(method, path);
      assert.ok([401, 404].includes(res.status), `${method} ${path} → ${res.status}`);
      assertJson(res, `${method} ${path}`);
    }
  });

  test("the public resume endpoint does not reveal whether a private resume exists", async () => {
    const user = await newUser();
    const resume = await newResume(user.token, "Secret");
    const priv = await call("GET", `/api/resumes/public/${resume._id}`);
    const missing = await call("GET", `/api/resumes/public/${oid().toString()}`);
    assert.equal(priv.status, missing.status);
    assert.deepEqual(priv.body, missing.body);
  });
});
