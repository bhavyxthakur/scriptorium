/**
 * Resumes: create / get / list / update / public / delete / duplicate.
 */
import { test, describe, after } from "node:test";
import assert from "node:assert/strict";
import { call, newUser, newResume, newFolder, db, closeDb, oid, uid, FULL_RESUME } from "../helpers/api.mjs";
import { assertJson, assertCleanMessage } from "../helpers/assertions.mjs";

after(closeDb);

const update = (token, resumeId, resumeData, extra = {}) =>
  call("PUT", "/api/resumes/update", { token, body: { resumeId, resumeData, ...extra } });
const rawResume = async (id) => (await db()).collection("resumes").findOne({ _id: oid(id) });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

describe("create", () => {
  test("with a title → 201, owned by caller", async () => {
    const u = await newUser();
    const res = await call("POST", "/api/resumes/create", { token: u.token, body: { title: "My CV" } });
    assert.equal(res.status, 201, res.text);
    assert.equal(res.body.resume.title, "My CV");
    assert.equal(res.body.resume.userId, u.user._id);
    assert.equal(res.body.resume.public, false);
    assert.equal(res.body.resume.folderId, null);
  });

  test("without a title → default 'Untitled Resume'", async () => {
    const u = await newUser();
    const res = await call("POST", "/api/resumes/create", { token: u.token, body: {} });
    assert.equal(res.status, 201, res.text);
    assert.equal(res.body.resume.title, "Untitled Resume");
  });

  test("with no request body at all → 201 with default title (not a TypeError)", async () => {
    const u = await newUser();
    const res = await call("POST", "/api/resumes/create", { token: u.token });
    assert.equal(res.status, 201, `${res.status} ${res.text}`);
    assert.equal(res.body.resume.title, "Untitled Resume");
  });

  test('empty / whitespace title "" → defaulted or rejected, never saved blank', async () => {
    const u = await newUser();
    for (const title of ["", "   "]) {
      const res = await call("POST", "/api/resumes/create", { token: u.token, body: { title } });
      if (res.status === 201) {
        assert.ok(res.body.resume.title.trim().length > 0, `title ${JSON.stringify(title)} saved blank`);
      } else {
        assert.equal(res.status, 400, res.text);
      }
    }
  });

  test("title as an object → 400; number is coerced or rejected", async (t) => {
    const u = await newUser();
    const obj = await call("POST", "/api/resumes/create", { token: u.token, body: { title: { $gt: "" } } });
    assert.equal(obj.status, 400, obj.text);
    assertJson(obj);
    t.diagnostic(`object title → 400 "${obj.body.message}"`);
    const num = await call("POST", "/api/resumes/create", { token: u.token, body: { title: 12345 } });
    t.diagnostic(`numeric title → ${num.status} ${JSON.stringify(num.body?.resume?.title ?? num.body)}`);
    assert.ok([201, 400].includes(num.status));
    if (num.status === 201) assert.equal(typeof num.body.resume.title, "string");
  });

  test("very long title (10k chars) is rejected or bounded", async () => {
    const u = await newUser();
    const res = await call("POST", "/api/resumes/create", { token: u.token, body: { title: "T".repeat(10_000) } });
    if (res.status === 201) {
      assert.ok(res.body.resume.title.length <= 200, `10k-char title stored verbatim (length ${res.body.resume.title.length})`);
    } else {
      assert.equal(res.status, 400, res.text);
    }
  });

  test("mass assignment on create (userId, public, _id) is ignored", async () => {
    const u = await newUser();
    const victim = await newUser();
    const forcedId = oid();
    const res = await call("POST", "/api/resumes/create", {
      token: u.token,
      body: { title: "MA", userId: victim.user._id, _id: forcedId.toString(), public: true },
    });
    assert.equal(res.status, 201, res.text);
    const stored = await rawResume(res.body.resume._id);
    assert.equal(stored.userId.toString(), u.user._id);
    assert.notEqual(stored._id.toString(), forcedId.toString());
    assert.equal(stored.public, false);
  });
});

describe("get / list", () => {
  test("get own → 200; another user's → 404", async () => {
    const a = await newUser();
    const b = await newUser();
    const r = await newResume(a.token, "A's");
    const own = await call("GET", `/api/resumes/get/${r._id}`, { token: a.token });
    assert.equal(own.status, 200, own.text);
    assert.equal(own.body.resume._id, r._id);
    const other = await call("GET", `/api/resumes/get/${r._id}`, { token: b.token });
    assert.equal(other.status, 404, other.text);
    assert.equal(other.body.resume, undefined);
  });

  test("nonexistent id → 404", async () => {
    const u = await newUser();
    const res = await call("GET", `/api/resumes/get/${oid()}`, { token: u.token });
    assert.equal(res.status, 404, res.text);
  });

  test('malformed id ("abc") → 400/404 with a clean message (no CastError text)', async () => {
    const u = await newUser();
    const res = await call("GET", "/api/resumes/get/abc", { token: u.token });
    assert.ok([400, 404].includes(res.status), res.text);
    assertJson(res);
    assert.doesNotMatch(res.body.message, /Cast to ObjectId/i, `leaks internals: ${res.body.message}`);
  });

  test("list returns only own resumes, sorted by updatedAt desc; an updated older one moves to the top", async () => {
    const a = await newUser();
    const b = await newUser();
    const r1 = await newResume(a.token, "first");
    await sleep(15);
    const r2 = await newResume(a.token, "second");
    await sleep(15);
    const r3 = await newResume(a.token, "third");
    await newResume(b.token, "b's");

    let list = await call("GET", "/api/users/resumes", { token: a.token });
    assert.equal(list.status, 200, list.text);
    assert.deepEqual(list.body.resumes.map((r) => r._id), [r3._id, r2._id, r1._id]);
    assert.ok(list.body.resumes.every((r) => r.userId === a.user._id));

    await sleep(15);
    assert.equal((await update(a.token, r1._id, { professional_summary: "bump" })).status, 200);
    list = await call("GET", "/api/users/resumes", { token: a.token });
    assert.deepEqual(list.body.resumes.map((r) => r._id), [r1._id, r3._id, r2._id]);
  });
});

describe("update", () => {
  test("JSON update persists", async () => {
    const u = await newUser();
    const r = await newResume(u.token);
    const res = await update(u.token, r._id, { title: "Renamed", skills: ["Go"] });
    assert.equal(res.status, 200, res.text);
    assert.equal(res.body.resume.title, "Renamed");
    const stored = await rawResume(r._id);
    assert.equal(stored.title, "Renamed");
    assert.deepEqual(stored.skills, ["Go"]);
  });

  test("multipart update with resumeData as a JSON string persists", async () => {
    const u = await newUser();
    const r = await newResume(u.token);
    const form = new FormData();
    form.append("resumeId", r._id);
    form.append("resumeData", JSON.stringify({ title: "Via form", professional_summary: "multipart" }));
    const res = await call("PUT", "/api/resumes/update", { token: u.token, form });
    assert.equal(res.status, 200, res.text);
    const stored = await rawResume(r._id);
    assert.equal(stored.title, "Via form");
    assert.equal(stored.professional_summary, "multipart");
  });

  test("invalid JSON string in resumeData → 400 JSON, resume unchanged", async () => {
    const u = await newUser();
    const r = await newResume(u.token, "Stable");
    const res = await update(u.token, r._id, "{not json");
    assert.equal(res.status, 400, res.text);
    assertJson(res);
    assert.equal((await rawResume(r._id)).title, "Stable");
  });

  test("missing resumeData → no crash and resume unchanged", async (t) => {
    const u = await newUser();
    const r = await newResume(u.token, "Keep");
    const res = await call("PUT", "/api/resumes/update", { token: u.token, body: { resumeId: r._id } });
    t.diagnostic(`update without resumeData → ${res.status}`);
    assert.ok([200, 400].includes(res.status), res.text);
    assert.equal((await rawResume(r._id)).title, "Keep");
  });

  test("missing resumeId → 400/404 and none of the caller's resumes is modified", async () => {
    const u = await newUser();
    const r = await newResume(u.token, "Untouched");
    const res = await call("PUT", "/api/resumes/update", { token: u.token, body: { resumeData: { title: "HIT" } } });
    assert.ok([400, 404].includes(res.status), `${res.status} ${res.text}`);
    assert.equal((await rawResume(r._id)).title, "Untouched");
  });

  test("resumeId as a query operator ({$ne:null}) is rejected, no resume modified", async () => {
    const u = await newUser();
    const r = await newResume(u.token, "Untouched");
    const res = await call("PUT", "/api/resumes/update", {
      token: u.token,
      body: { resumeId: { $ne: null }, resumeData: { title: "HIT via $ne" } },
    });
    assert.ok([400, 404].includes(res.status), `${res.status} ${res.text}`);
    assert.equal((await rawResume(r._id)).title, "Untouched", "operator in resumeId selected and modified a resume");
  });

  test("malformed resumeId → 400/404 with a clean message", async () => {
    const u = await newUser();
    const res = await update(u.token, "abc", { title: "x" });
    assert.ok([400, 404].includes(res.status), res.text);
    assertCleanMessage(res, "malformed resumeId on update");
  });

  test("attempts to overwrite userId / _id / createdAt / updatedAt are ignored", async () => {
    const u = await newUser();
    const other = await newUser();
    const r = await newResume(u.token, "Owned");
    const before = await rawResume(r._id);
    const res = await update(u.token, r._id, {
      title: "Still mine",
      userId: other.user._id,
      _id: oid().toString(),
      createdAt: "2000-01-01T00:00:00.000Z",
      updatedAt: "2000-01-01T00:00:00.000Z",
      __v: 99,
    });
    assert.equal(res.status, 200, res.text);
    const after = await rawResume(r._id);
    assert.equal(after.title, "Still mine");
    assert.equal(after.userId.toString(), u.user._id);
    assert.equal(after.createdAt.getTime(), before.createdAt.getTime());
    assert.ok(after.updatedAt.getFullYear() > 2020);
  });

  test("update operators in resumeData ($set / $unset) cannot change ownership", async () => {
    const u = await newUser();
    const victim = await newUser();
    const r = await newResume(u.token, "Operator");
    const res = await update(u.token, r._id, { $set: { userId: victim.user._id } });
    const after = await rawResume(r._id);
    assert.equal(after.userId?.toString(), u.user._id, `$set changed userId (status ${res.status}) — resume now owned by another user`);

    const r2 = await newResume(u.token, "Operator2");
    await update(u.token, r2._id, { $unset: { userId: 1 } });
    const after2 = await rawResume(r2._id);
    assert.equal(after2.userId?.toString(), u.user._id, "$unset removed the owner (orphaned resume)");
  });

  test("update operators in resumeData cannot bypass the folder-ownership check", async () => {
    const u = await newUser();
    const victim = await newUser();
    const vf = await newFolder(victim.token, "Victim folder");
    const r = await newResume(u.token);
    await update(u.token, r._id, { $set: { folderId: vf._id } });
    const after = await rawResume(r._id);
    assert.equal(after.folderId, null, "resume was moved into another user's folder via $set");
  });

  test("aggregation-pipeline (array) resumeData cannot rewrite the document", async () => {
    const u = await newUser();
    const victim = await newUser();
    const r = await newResume(u.token, "Pipeline");
    const res = await update(u.token, r._id, [{ $set: { userId: oid(victim.user._id).toString(), title: "pipelined" } }]);
    const after = await rawResume(r._id);
    assert.equal(after.userId?.toString(), u.user._id, `pipeline update changed owner (status ${res.status})`);
    assert.ok(res.status < 500);
  });

  test("updating another user's resume → 404 and DB unchanged", async () => {
    const a = await newUser();
    const b = await newUser();
    const r = await newResume(a.token, "A only", FULL_RESUME);
    const before = await rawResume(r._id);
    const res = await update(b.token, r._id, { title: "Hijacked", public: true });
    assert.equal(res.status, 404, res.text);
    const after = await rawResume(r._id);
    assert.deepEqual(after, before);
  });

  for (const data of [
    { experience: "x" },
    { skills: { a: 1 } },
    { public: "maybe" },
    { certification: [{ issue_date: "not a date" }] },
    { personal_info: "nope" },
    { personal_info: ["a", "b"] },
  ]) {
    const [field] = Object.keys(data);
    test(`wrong type ${JSON.stringify(data)} → 400 not 500, resume not corrupted`, async () => {
      const u = await newUser();
      const r = await newResume(u.token, "Typed", FULL_RESUME);
      const before = await rawResume(r._id);
      const res = await update(u.token, r._id, data);
      const after = await rawResume(r._id);
      assert.deepEqual(after[field], before[field], `${field} was overwritten with ${JSON.stringify(after[field])} (status ${res.status})`);
      assert.equal(res.status, 400, `${JSON.stringify(data)} → ${res.status}`);
      assertJson(res);
    });
  }

  test("unknown fields are dropped", async () => {
    const u = await newUser();
    const r = await newResume(u.token);
    const res = await update(u.token, r._id, { title: "Known", isAdmin: true, hacked: { deep: 1 } });
    assert.equal(res.status, 200, res.text);
    const stored = await rawResume(r._id);
    assert.equal(stored.isAdmin, undefined);
    assert.equal(stored.hacked, undefined);
  });

  test("full round-trip of FULL_RESUME: every field persists", async (t) => {
    const u = await newUser();
    const r = await newResume(u.token, "Full", FULL_RESUME);
    const res = await call("GET", `/api/resumes/get/${r._id}`, { token: u.token });
    assert.equal(res.status, 200, res.text);
    const got = res.body.resume;
    for (const key of ["professional_summary", "template", "accent_color", "font_family"]) {
      assert.equal(got[key], FULL_RESUME[key], key);
    }
    assert.deepEqual(got.skills, FULL_RESUME.skills);
    assert.deepEqual(got.personal_info, { image: "", ...FULL_RESUME.personal_info });
    const strip = (arr) => arr.map(({ _id, ...rest }) => rest);
    for (const section of ["experience", "project", "education"]) {
      assert.deepEqual(strip(got[section]), FULL_RESUME[section], section);
      assert.ok(got[section].every((item) => item._id), `${section} items have _ids`);
    }
    const [cert] = strip(got.certification);
    const { issue_date, ...certRest } = cert;
    const { issue_date: sentDate, ...sentRest } = FULL_RESUME.certification[0];
    assert.deepEqual(certRest, sentRest);
    t.diagnostic(`certification issue_date sent "${sentDate}" → returned ${JSON.stringify(issue_date)}`);
    assert.ok(String(issue_date).startsWith("2025-03"), `issue_date lost its year-month: ${issue_date}`);
  });

  test("payload size: 200 KB summary via JSON succeeds", async () => {
    const u = await newUser();
    const r = await newResume(u.token);
    const big = "x".repeat(200 * 1024);
    const res = await update(u.token, r._id, { professional_summary: big });
    assert.equal(res.status, 200, res.text.slice(0, 200));
    assert.equal((await rawResume(r._id)).professional_summary.length, big.length);
  });

  test("payload size: 2 MB JSON body → clean JSON 413 (not an HTML page)", async () => {
    const u = await newUser();
    const r = await newResume(u.token);
    const res = await update(u.token, r._id, { professional_summary: "x".repeat(2 * 1024 * 1024) });
    assert.equal(res.status, 413, res.text.slice(0, 200));
    assertJson(res, "413 response");
    assert.doesNotMatch(res.text, /<html|<pre>/i);
  });

  test("payload size: 2 MB resumeData via multipart → clean JSON 413/400 (not an HTML 500)", async () => {
    const u = await newUser();
    const r = await newResume(u.token);
    const form = new FormData();
    form.append("resumeId", r._id);
    form.append("resumeData", JSON.stringify({ professional_summary: "x".repeat(2 * 1024 * 1024) }));
    const res = await call("PUT", "/api/resumes/update", { token: u.token, form });
    assert.ok([400, 413].includes(res.status), `${res.status} ${res.text.slice(0, 200)}`);
    assertJson(res, "multipart oversize response");
  });
});

describe("public view", () => {
  test("private → 404; public:true → 200; back to false → 404", async () => {
    const u = await newUser();
    const r = await newResume(u.token, "Pub", FULL_RESUME);
    assert.equal((await call("GET", `/api/resumes/public/${r._id}`)).status, 404);
    assert.equal((await update(u.token, r._id, { public: true })).status, 200);
    const pub = await call("GET", `/api/resumes/public/${r._id}`);
    assert.equal(pub.status, 200, pub.text);
    assert.equal(pub.body.resume.personal_info.full_name, FULL_RESUME.personal_info.full_name);
    assert.equal((await update(u.token, r._id, { public: false })).status, 200);
    assert.equal((await call("GET", `/api/resumes/public/${r._id}`)).status, 404);
  });

  test("public response does not expose private fields (userId, folderId)", async () => {
    const u = await newUser();
    const f = await newFolder(u.token);
    const r = await newResume(u.token, "Pub2", { ...FULL_RESUME, public: true, folderId: f._id });
    const pub = await call("GET", `/api/resumes/public/${r._id}`);
    assert.equal(pub.status, 200, pub.text);
    const leaked = ["userId", "folderId"].filter((k) => k in pub.body.resume);
    assert.deepEqual(leaked, [], `public endpoint leaks: ${leaked.map((k) => `${k}=${pub.body.resume[k]}`).join(", ")}`);
  });

  test("public: malformed / nonexistent id → 404 (or 400) with a clean message", async () => {
    const bad = await call("GET", "/api/resumes/public/abc");
    assert.ok([400, 404].includes(bad.status), bad.text);
    assertCleanMessage(bad, "public malformed id");
    assert.equal((await call("GET", `/api/resumes/public/${oid()}`)).status, 404);
  });
});

describe("delete", () => {
  test("own resume → 200 and gone", async () => {
    const u = await newUser();
    const r = await newResume(u.token);
    const res = await call("DELETE", `/api/resumes/delete/${r._id}`, { token: u.token });
    assert.equal(res.status, 200, res.text);
    assert.equal(await rawResume(r._id), null);
    assert.equal((await call("GET", `/api/resumes/get/${r._id}`, { token: u.token })).status, 404);
  });

  test("another user's resume → 404 and NOT deleted", async () => {
    const a = await newUser();
    const b = await newUser();
    const r = await newResume(a.token, "Survivor");
    const res = await call("DELETE", `/api/resumes/delete/${r._id}`, { token: b.token });
    assert.ok(await rawResume(r._id), "another user's resume was deleted!");
    assert.equal(res.status, 404, `deleting someone else's resume → ${res.status} "${res.body?.message}"`);
  });

  test("nonexistent id → 404", async () => {
    const u = await newUser();
    const res = await call("DELETE", `/api/resumes/delete/${oid()}`, { token: u.token });
    assert.equal(res.status, 404, `${res.status} "${res.body?.message}"`);
  });

  test("malformed id → 404 (or 400) with a clean message", async () => {
    const u = await newUser();
    const res = await call("DELETE", "/api/resumes/delete/abc", { token: u.token });
    assert.ok([400, 404].includes(res.status), `${res.status} "${res.body?.message}"`);
    assertCleanMessage(res, "delete malformed id");
  });
});

describe("duplicate", () => {
  test("copy: new _id, public:false, '(copy)' title, same content/template/accent/font/folderId, fresh sub-doc ids", async () => {
    const u = await newUser();
    const f = await newFolder(u.token);
    const r = await newResume(u.token, "Original", { ...FULL_RESUME, public: true, folderId: f._id });
    const res = await call("POST", `/api/resumes/duplicate/${r._id}`, { token: u.token });
    assert.equal(res.status, 201, res.text);
    const copy = res.body.resume;
    assert.notEqual(copy._id, r._id);
    assert.equal(copy.title, "Original (copy)");
    assert.equal(copy.public, false);
    assert.equal(copy.userId, u.user._id);
    assert.equal(copy.folderId, f._id);
    for (const key of ["template", "accent_color", "font_family", "professional_summary"]) {
      assert.equal(copy[key], r[key], key);
    }
    assert.deepEqual(copy.skills, r.skills);
    assert.deepEqual(copy.personal_info, r.personal_info);
    const strip = (arr) => arr.map(({ _id, ...rest }) => rest);
    for (const section of ["experience", "project", "education", "certification"]) {
      assert.deepEqual(strip(copy[section]), strip(r[section]), section);
      const origIds = new Set(r[section].map((i) => i._id));
      assert.ok(copy[section].every((i) => i._id && !origIds.has(i._id)), `${section} sub-document ids must differ`);
    }
  });

  test("custom title is used (trimmed)", async () => {
    const u = await newUser();
    const r = await newResume(u.token, "Base");
    const res = await call("POST", `/api/resumes/duplicate/${r._id}`, { token: u.token, body: { title: "  Custom  " } });
    assert.equal(res.status, 201, res.text);
    assert.equal(res.body.resume.title, "Custom");
  });

  test("editing the copy does not change the original", async () => {
    const u = await newUser();
    const r = await newResume(u.token, "Orig", FULL_RESUME);
    const before = await rawResume(r._id);
    const copy = (await call("POST", `/api/resumes/duplicate/${r._id}`, { token: u.token })).body.resume;
    const res = await update(u.token, copy._id, {
      professional_summary: "changed",
      skills: ["Only"],
      experience: [{ company: "New" }],
    });
    assert.equal(res.status, 200, res.text);
    assert.deepEqual(await rawResume(r._id), before);
  });

  test("duplicating another user's resume → 404, nothing created", async () => {
    const a = await newUser();
    const b = await newUser();
    const r = await newResume(a.token, "Secret", FULL_RESUME);
    const res = await call("POST", `/api/resumes/duplicate/${r._id}`, { token: b.token });
    assert.equal(res.status, 404, res.text);
    assert.equal(await (await db()).collection("resumes").countDocuments({ userId: oid(b.user._id) }), 0);
  });

  test("malformed / nonexistent id → 404", async () => {
    const u = await newUser();
    assert.equal((await call("POST", "/api/resumes/duplicate/abc", { token: u.token })).status, 404);
    assert.equal((await call("POST", `/api/resumes/duplicate/${oid()}`, { token: u.token })).status, 404);
  });

  test("(diagnostic) title after chained duplicates", async (t) => {
    const u = await newUser();
    let r = await newResume(u.token, `Chain ${uid()}`);
    for (let i = 0; i < 3; i++) {
      r = (await call("POST", `/api/resumes/duplicate/${r._id}`, { token: u.token })).body.resume;
    }
    t.diagnostic(`title after 3 chained duplicates: "${r.title}"`);
  });
});
