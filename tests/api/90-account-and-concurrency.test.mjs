/**
 * API: account settings (PUT/DELETE /api/users/me, PUT /api/users/password),
 * session revocation through token versions, optimistic concurrency on
 * PUT /api/resumes/update (expectedUpdatedAt → 409) and "last edited"
 * timestamps that folder moves must not change.
 */
import { after, describe, test } from "node:test";
import assert from "node:assert/strict";
import { call, closeDb, db, newFolder, newResume, newUser, oid, signToken, FULL_RESUME } from "../helpers/api.mjs";
import { assertCleanMessage, assertJson, findKey } from "../helpers/assertions.mjs";

after(closeDb);

const CONFLICT = "This resume was changed in another tab or window. Reload to get the latest version.";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rawResume = async (id) => (await db()).collection("resumes").findOne({ _id: oid(id) });
const rawUser = async (id) => (await db()).collection("users").findOne({ _id: oid(id) });
const login = (email, password) => call("POST", "/api/users/login", { body: { email, password } });
const changePassword = (token, body) => call("PUT", "/api/users/password", { token, body });
const deleteAccount = (token, body) => call("DELETE", "/api/users/me", { token, body });
const save = (token, resumeId, resumeData, extra = {}) =>
  call("PUT", "/api/resumes/update", { token, body: { resumeId, resumeData, ...extra } });

describe("PUT /api/users/me (change name)", () => {
  test("renames, trims, and returns the same user shape as GET /api/users/data", async () => {
    const u = await newUser();
    const res = await call("PUT", "/api/users/me", { token: u.token, body: { name: "  Priya Sharma  " } });
    assert.equal(res.status, 200, res.text);
    assertJson(res);
    assert.equal(res.body.user.name, "Priya Sharma");
    assert.equal(findKey(res.body, "password"), null, "password hash leaked");
    assert.equal(findKey(res.body, "tokenVersion"), null, "tokenVersion leaked");

    const data = await call("GET", "/api/users/data", { token: u.token });
    assert.deepEqual(Object.keys(res.body.user).sort(), Object.keys(data.body.user).sort());
    assert.equal(data.body.user.name, "Priya Sharma");
    assert.equal(data.body.user.email, u.email, "email unchanged");
  });

  test("blank, missing, non-string and 81-character names → 400; 80 characters is fine", async () => {
    const u = await newUser();
    for (const name of [undefined, "", "   ", 42, ["x"], { $ne: null }, "x".repeat(81)]) {
      const res = await call("PUT", "/api/users/me", { token: u.token, body: { name } });
      assert.equal(res.status, 400, `${JSON.stringify(name)} → ${res.status} ${res.text}`);
      assertCleanMessage(res);
    }
    const ok = await call("PUT", "/api/users/me", { token: u.token, body: { name: "x".repeat(80) } });
    assert.equal(ok.status, 200, ok.text);
  });

  test("other fields (email, password, _id) cannot be changed through it", async () => {
    const u = await newUser();
    const res = await call("PUT", "/api/users/me", {
      token: u.token,
      body: { name: "New", email: "hijack@example.test", password: "x", _id: oid().toString(), tokenVersion: 5 },
    });
    assert.equal(res.status, 200, res.text);
    const stored = await rawUser(u.user._id);
    assert.equal(stored.email, u.email);
    assert.equal(stored.tokenVersion ?? 0, 0);
    assert.equal((await login(u.email, u.password)).status, 200);
  });

  test("requires a token", async () => {
    const res = await call("PUT", "/api/users/me", { body: { name: "x" } });
    assert.equal(res.status, 401);
    assertJson(res);
  });
});

describe("PUT /api/users/password", () => {
  test("wrong current password → 401 with a clear message, nothing changes", async () => {
    const u = await newUser();
    const res = await changePassword(u.token, { currentPassword: "not-it", newPassword: "brand-new-pw" });
    assert.equal(res.status, 401, res.text);
    assert.equal(res.body.message, "Current password is incorrect");
    // The caller's session is still valid (a wrong password is not a lost session).
    assert.equal((await call("GET", "/api/users/data", { token: u.token })).status, 200);
    assert.equal((await login(u.email, u.password)).status, 200);
  });

  test("new password shorter than 6 or longer than 72 characters → 400", async () => {
    const u = await newUser();
    for (const newPassword of ["12345", "x".repeat(73), "", undefined, 123456]) {
      const res = await changePassword(u.token, { currentPassword: u.password, newPassword });
      assert.equal(res.status, 400, `${JSON.stringify(newPassword)} → ${res.status} ${res.text}`);
      assertCleanMessage(res);
    }
    assert.equal((await login(u.email, u.password)).status, 200, "password must be unchanged");
  });

  test("missing current password → 400", async () => {
    const u = await newUser();
    const res = await changePassword(u.token, { newPassword: "brand-new-pw" });
    assert.equal(res.status, 400, res.text);
  });

  test("success: returns a fresh token for this browser and signs out every other session", async () => {
    const u = await newUser();
    const otherDevice = (await login(u.email, u.password)).body.token;
    assert.equal((await call("GET", "/api/users/data", { token: otherDevice })).status, 200);

    const res = await changePassword(u.token, { currentPassword: u.password, newPassword: "brand-new-pw" });
    assert.equal(res.status, 200, res.text);
    assert.equal(res.body.message, "Password updated");
    assert.equal(typeof res.body.token, "string");

    // The fresh token works; the old ones (this browser's and the other device's) don't.
    assert.equal((await call("GET", "/api/users/data", { token: res.body.token })).status, 200);
    for (const old of [u.token, otherDevice]) {
      const rejected = await call("GET", "/api/users/data", { token: old });
      assert.equal(rejected.status, 401, rejected.text);
      assertJson(rejected);
    }

    // Only the new password logs in.
    assert.notEqual((await login(u.email, u.password)).status, 200);
    assert.equal((await login(u.email, "brand-new-pw")).status, 200);
  });

  test("tokens issued before token versions existed (no tokenVersion claim) count as version 0", async () => {
    const u = await newUser();
    const legacy = signToken({ userId: u.user._id });
    assert.equal((await call("GET", "/api/users/data", { token: legacy })).status, 200);

    const res = await changePassword(legacy, { currentPassword: u.password, newPassword: "brand-new-pw" });
    assert.equal(res.status, 200, res.text);
    assert.equal((await call("GET", "/api/users/data", { token: legacy })).status, 401);
    assert.equal((await call("GET", "/api/users/data", { token: res.body.token })).status, 200);
  });

  test("failed attempts are rate limited per user (429 after 10)", async () => {
    const u = await newUser();
    const statuses = [];
    for (let i = 0; i < 11; i++) {
      statuses.push((await changePassword(u.token, { currentPassword: `wrong-${i}`, newPassword: "brand-new-pw" })).status);
    }
    assert.deepEqual(statuses.slice(0, 10), Array(10).fill(401), statuses.join(","));
    assert.equal(statuses[10], 429);
    // Another user is unaffected.
    const other = await newUser();
    assert.equal((await changePassword(other.token, { currentPassword: "nope", newPassword: "brand-new-pw" })).status, 401);
  });

  test("requires a token", async () => {
    const res = await changePassword(undefined, { currentPassword: "x", newPassword: "yyyyyy" });
    assert.equal(res.status, 401);
  });
});

describe("DELETE /api/users/me", () => {
  test("wrong or missing password → 401/400 and nothing is deleted", async () => {
    const u = await newUser();
    const r = await newResume(u.token, "Keep me");
    const wrong = await deleteAccount(u.token, { password: "not-it" });
    assert.equal(wrong.status, 401, wrong.text);
    assert.match(wrong.body.message, /incorrect/i);
    const missing = await deleteAccount(u.token, {});
    assert.equal(missing.status, 400, missing.text);
    assert.ok(await rawUser(u.user._id), "user deleted");
    assert.ok(await rawResume(r._id), "resume deleted");
    assert.equal((await call("GET", "/api/users/data", { token: u.token })).status, 200);
  });

  test("success deletes the user, their resumes and folders — and nobody else's", async () => {
    const u = await newUser();
    const other = await newUser();
    const folder = await newFolder(u.token);
    await newResume(u.token, "Mine 1", { folderId: folder._id });
    await newResume(u.token, "Mine 2");
    const theirs = await newResume(other.token, "Theirs");
    const theirFolder = await newFolder(other.token);

    const res = await deleteAccount(u.token, { password: u.password });
    assert.equal(res.status, 200, res.text);
    assert.deepEqual(res.body, { message: "Account deleted" });

    const database = await db();
    const userId = oid(u.user._id);
    assert.equal(await database.collection("users").countDocuments({ _id: userId }), 0);
    assert.equal(await database.collection("resumes").countDocuments({ userId }), 0);
    assert.equal(await database.collection("folders").countDocuments({ userId }), 0);
    assert.ok(await rawResume(theirs._id), "another user's resume was deleted");
    assert.ok(await database.collection("folders").findOne({ _id: oid(theirFolder._id) }), "another user's folder was deleted");

    // The token stops working and the email can't log in any more.
    assert.equal((await call("GET", "/api/users/data", { token: u.token })).status, 401);
    assert.equal((await login(u.email, u.password)).status, 400);
  });

  test("failed attempts are rate limited per user", async () => {
    const u = await newUser();
    const statuses = [];
    for (let i = 0; i < 11; i++) statuses.push((await deleteAccount(u.token, { password: `wrong-${i}` })).status);
    assert.equal(statuses[10], 429, statuses.join(","));
    assert.ok(await rawUser(u.user._id));
  });
});

describe("optimistic concurrency on PUT /api/resumes/update", () => {
  test("GET /api/resumes/get and update responses include updatedAt", async () => {
    const u = await newUser();
    const r = await newResume(u.token);
    const got = await call("GET", `/api/resumes/get/${r._id}`, { token: u.token });
    assert.equal(got.status, 200, got.text);
    assert.equal(typeof got.body.resume.updatedAt, "string");
    assert.ok(!Number.isNaN(Date.parse(got.body.resume.updatedAt)));
    const saved = await save(u.token, r._id, { professional_summary: "x" });
    assert.equal(typeof saved.body.resume.updatedAt, "string");
  });

  test("matching expectedUpdatedAt saves; a stale one → 409 and nothing is written", async () => {
    const u = await newUser();
    const r = await newResume(u.token, "Concurrent", FULL_RESUME);
    const loaded = (await call("GET", `/api/resumes/get/${r._id}`, { token: u.token })).body.resume;

    // Tab A saves with the version it loaded.
    await sleep(10);
    const a = await save(u.token, r._id, { professional_summary: "From tab A" }, { expectedUpdatedAt: loaded.updatedAt });
    assert.equal(a.status, 200, a.text);
    assert.notEqual(a.body.resume.updatedAt, loaded.updatedAt, "updatedAt must advance");

    // Tab B still has the old version → conflict.
    const b = await save(u.token, r._id, { professional_summary: "From tab B" }, { expectedUpdatedAt: loaded.updatedAt });
    assert.equal(b.status, 409, b.text);
    assertJson(b);
    assert.deepEqual(b.body, { message: CONFLICT });
    assert.equal((await rawResume(r._id)).professional_summary, "From tab A");

    // Tab A keeps saving with the version each response returns.
    const a2 = await save(u.token, r._id, { professional_summary: "A again" }, { expectedUpdatedAt: a.body.resume.updatedAt });
    assert.equal(a2.status, 200, a2.text);
  });

  test("without expectedUpdatedAt the save always applies (backward compatible)", async () => {
    const u = await newUser();
    const r = await newResume(u.token);
    assert.equal((await save(u.token, r._id, { title: "one" })).status, 200);
    assert.equal((await save(u.token, r._id, { title: "two" })).status, 200);
    for (const empty of [null, ""]) {
      assert.equal((await save(u.token, r._id, { title: "three" }, { expectedUpdatedAt: empty })).status, 200);
    }
  });

  test("works as a multipart field alongside resumeData", async () => {
    const u = await newUser();
    const r = await newResume(u.token);
    const form = new FormData();
    form.append("resumeId", r._id);
    form.append("resumeData", JSON.stringify({ title: "multipart" }));
    form.append("expectedUpdatedAt", new Date(Date.parse(r.updatedAt) - 60_000).toISOString());
    const stale = await call("PUT", "/api/resumes/update", { token: u.token, form });
    assert.equal(stale.status, 409, stale.text);
    assert.equal(stale.body.message, CONFLICT);

    const fresh = new FormData();
    fresh.append("resumeId", r._id);
    fresh.append("resumeData", JSON.stringify({ title: "multipart" }));
    fresh.append("expectedUpdatedAt", r.updatedAt);
    const ok = await call("PUT", "/api/resumes/update", { token: u.token, form: fresh });
    assert.equal(ok.status, 200, ok.text);
    assert.equal(ok.body.resume.title, "multipart");
  });

  test("an invalid expectedUpdatedAt → 400; another user's or a missing resume → 404 (not 409)", async () => {
    const u = await newUser();
    const other = await newUser();
    const r = await newResume(u.token);
    for (const bad of ["yesterday", 12345, { $gt: "" }]) {
      const res = await save(u.token, r._id, { title: "x" }, { expectedUpdatedAt: bad });
      assert.equal(res.status, 400, `${JSON.stringify(bad)} → ${res.status} ${res.text}`);
    }
    const foreign = await save(other.token, r._id, { title: "x" }, { expectedUpdatedAt: r.updatedAt });
    assert.equal(foreign.status, 404, foreign.text);
    const missing = await save(u.token, oid().toString(), { title: "x" }, { expectedUpdatedAt: r.updatedAt });
    assert.equal(missing.status, 404, missing.text);
  });
});

describe('folder moves do not change "last edited"', () => {
  test("moving a resume in and out of folders keeps updatedAt; a content edit changes it", async () => {
    const u = await newUser();
    const folder = await newFolder(u.token);
    const r = await newResume(u.token);
    const before = (await rawResume(r._id)).updatedAt.getTime();

    await sleep(15);
    const moved = await save(u.token, r._id, { folderId: folder._id });
    assert.equal(moved.status, 200, moved.text);
    assert.equal((await rawResume(r._id)).folderId.toString(), folder._id);
    assert.equal((await rawResume(r._id)).updatedAt.getTime(), before, "moving into a folder bumped updatedAt");

    await sleep(15);
    assert.equal((await save(u.token, r._id, { folderId: null })).status, 200);
    assert.equal((await rawResume(r._id)).updatedAt.getTime(), before, "unfiling bumped updatedAt");

    await sleep(15);
    assert.equal((await save(u.token, r._id, { title: "Edited" })).status, 200);
    assert.ok((await rawResume(r._id)).updatedAt.getTime() > before, "a real edit must bump updatedAt");
  });

  test("a folder move honours expectedUpdatedAt and keeps it valid for the editor", async () => {
    const u = await newUser();
    const folder = await newFolder(u.token);
    const r = await newResume(u.token);
    const moved = await save(u.token, r._id, { folderId: folder._id }, { expectedUpdatedAt: r.updatedAt });
    assert.equal(moved.status, 200, moved.text);
    // The editor's loaded version is still current after the move.
    const edit = await save(u.token, r._id, { title: "Still mine" }, { expectedUpdatedAt: r.updatedAt });
    assert.equal(edit.status, 200, edit.text);
  });

  test("deleting a folder unfiles its resumes without changing their updatedAt", async () => {
    const u = await newUser();
    const folder = await newFolder(u.token);
    const r = await newResume(u.token, "Filed", { folderId: folder._id });
    const before = (await rawResume(r._id)).updatedAt.getTime();
    await sleep(15);
    const res = await call("DELETE", `/api/folders/${folder._id}`, { token: u.token });
    assert.equal(res.status, 200, res.text);
    const after = await rawResume(r._id);
    assert.equal(after.folderId, null);
    assert.equal(after.updatedAt.getTime(), before);
  });
});
