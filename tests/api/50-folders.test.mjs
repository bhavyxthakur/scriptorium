/**
 * Folders: /api/folders and moving resumes between folders.
 */
import { test, describe, after } from "node:test";
import assert from "node:assert/strict";
import { call, newUser, newResume, newFolder, db, closeDb, oid } from "../helpers/api.mjs";
import { assertJson, assertCleanMessage } from "../helpers/assertions.mjs";

after(closeDb);

const create = (token, body) => call("POST", "/api/folders", { token, body });
const rawFolder = async (id) => (await db()).collection("folders").findOne({ _id: oid(id) });
const rawResume = async (id) => (await db()).collection("resumes").findOne({ _id: oid(id) });
const move = (token, resumeId, folderId) =>
  call("PUT", "/api/resumes/update", { token, body: { resumeId, resumeData: { folderId } } });

describe("create / validate", () => {
  test("create → 201 with default colour, owned by caller", async () => {
    const u = await newUser();
    const res = await create(u.token, { name: "Applications" });
    assert.equal(res.status, 201, res.text);
    assert.equal(res.body.folder.name, "Applications");
    assert.equal(res.body.folder.userId, u.user._id);
    assert.match(res.body.folder.color, /^#[0-9a-f]{6}$/i);
  });

  test("blank / whitespace / missing / non-string name → 400", async () => {
    const u = await newUser();
    for (const body of [{ name: "" }, { name: "   " }, {}, { name: 42 }, { name: { $gt: "" } }]) {
      const res = await create(u.token, body);
      assert.equal(res.status, 400, `${JSON.stringify(body)} → ${res.status}`);
      assertJson(res);
    }
  });

  test("name length: 60 ok, 61 → 400 with a clean message", async () => {
    const u = await newUser();
    assert.equal((await create(u.token, { name: "a".repeat(60) })).status, 201);
    const long = await create(u.token, { name: "a".repeat(61) });
    assert.equal(long.status, 400, long.text);
    assertJson(long);
  });

  test("name is trimmed (and 60 chars + surrounding spaces is accepted)", async () => {
    const u = await newUser();
    const res = await create(u.token, { name: "   Trim me  " });
    assert.equal(res.status, 201, res.text);
    assert.equal(res.body.folder.name, "Trim me");
    const padded = await create(u.token, { name: `  ${"b".repeat(60)}  ` });
    assert.equal(padded.status, 201, padded.text);
    assert.equal(padded.body.folder.name.length, 60);
  });

  test("mass assignment (userId, _id) on create is ignored", async () => {
    const u = await newUser();
    const victim = await newUser();
    const res = await create(u.token, { name: "MA", userId: victim.user._id, _id: oid().toString() });
    assert.equal(res.status, 201, res.text);
    const stored = await rawFolder(res.body.folder._id);
    assert.equal(stored.userId.toString(), u.user._id);
  });

  test("[low] duplicate folder names for the same user are rejected (400/409)", async () => {
    const u = await newUser();
    assert.equal((await create(u.token, { name: "Jobs" })).status, 201);
    const dup = await create(u.token, { name: "Jobs" });
    const dupCase = await create(u.token, { name: " jobs " });
    assert.ok([400, 409].includes(dup.status), `exact duplicate → ${dup.status}`);
    assert.ok([400, 409].includes(dupCase.status), `case/space duplicate → ${dupCase.status}`);
  });

  test("same folder name for different users is allowed", async () => {
    const a = await newUser();
    const b = await newUser();
    assert.equal((await create(a.token, { name: "Shared name" })).status, 201);
    assert.equal((await create(b.token, { name: "Shared name" })).status, 201);
  });

  test("[low] non-hex colours are rejected (create and update)", async () => {
    const u = await newUser();
    const bad = ["javascript:alert(1)", "red; background:url(x)", "#12345g", "</style><script>", "x".repeat(5000)];
    const accepted = [];
    for (const color of bad) {
      const res = await create(u.token, { name: "Col", color });
      if (res.status !== 400) accepted.push(`create ${JSON.stringify(color.slice(0, 30))} → ${res.status}`);
    }
    const f = await newFolder(u.token, "Good", "#aabbcc");
    for (const color of bad) {
      const res = await call("PUT", `/api/folders/${f._id}`, { token: u.token, body: { color } });
      if (res.status !== 400) accepted.push(`update ${JSON.stringify(color.slice(0, 30))} → ${res.status}`);
    }
    assert.deepEqual(accepted, [], `invalid colours accepted:\n  ${accepted.join("\n  ")}`);
  });

  test("valid hex colours are accepted", async () => {
    const u = await newUser();
    for (const color of ["#abc", "#A1B2C3"]) {
      const res = await create(u.token, { name: `C ${color}`, color });
      assert.equal(res.status, 201, res.text);
      assert.equal(res.body.folder.color, color);
    }
  });
});

describe("rename / delete ownership", () => {
  test("rename own → 200 trimmed; empty → 400; 61 chars → 400", async () => {
    const u = await newUser();
    const f = await newFolder(u.token, "Old");
    const ok = await call("PUT", `/api/folders/${f._id}`, { token: u.token, body: { name: "  New  " } });
    assert.equal(ok.status, 200, ok.text);
    assert.equal(ok.body.folder.name, "New");
    assert.equal((await call("PUT", `/api/folders/${f._id}`, { token: u.token, body: { name: " " } })).status, 400);
    const long = await call("PUT", `/api/folders/${f._id}`, { token: u.token, body: { name: "z".repeat(61) } });
    assert.equal(long.status, 400, long.text);
    assert.equal((await rawFolder(f._id)).name, "New");
  });

  test("rename another user's folder → 404 and unchanged", async () => {
    const a = await newUser();
    const b = await newUser();
    const f = await newFolder(a.token, "Mine", "#111111");
    const res = await call("PUT", `/api/folders/${f._id}`, { token: b.token, body: { name: "Stolen", color: "#222222" } });
    assert.equal(res.status, 404, res.text);
    const stored = await rawFolder(f._id);
    assert.equal(stored.name, "Mine");
    assert.equal(stored.color, "#111111");
  });

  test("delete another user's folder → 404 and it still exists", async () => {
    const a = await newUser();
    const b = await newUser();
    const f = await newFolder(a.token);
    const res = await call("DELETE", `/api/folders/${f._id}`, { token: b.token });
    assert.equal(res.status, 404, res.text);
    assert.ok(await rawFolder(f._id));
  });

  test("malformed / nonexistent folder id in routes → 404 clean JSON", async () => {
    const u = await newUser();
    for (const [method, path] of [
      ["PUT", "/api/folders/abc"],
      ["DELETE", "/api/folders/abc"],
      ["PUT", `/api/folders/${oid()}`],
      ["DELETE", `/api/folders/${oid()}`],
    ]) {
      const res = await call(method, path, { token: u.token, body: { name: "x" } });
      assert.equal(res.status, 404, `${method} ${path} → ${res.status}`);
      assertJson(res);
      assertCleanMessage(res, `${method} ${path}`);
    }
  });
});

describe("list", () => {
  test("lists only own folders", async () => {
    const a = await newUser();
    const b = await newUser();
    await newFolder(a.token, "A1");
    await newFolder(b.token, "B1");
    const res = await call("GET", "/api/folders", { token: a.token });
    assert.equal(res.status, 200, res.text);
    assert.deepEqual(res.body.folders.map((f) => f.name), ["A1"]);
  });

  test("[low] sorted case-insensitively by name (Alpha, beta, Delta, gamma)", async () => {
    const u = await newUser();
    for (const name of ["beta", "Alpha", "gamma", "Delta"]) await newFolder(u.token, name);
    const res = await call("GET", "/api/folders", { token: u.token });
    assert.deepEqual(res.body.folders.map((f) => f.name), ["Alpha", "beta", "Delta", "gamma"]);
  });
});

describe("folder deletion and resume filing", () => {
  test("deleting a folder unfiles only its resumes; other folders and other users untouched", async () => {
    const a = await newUser();
    const b = await newUser();
    const f1 = await newFolder(a.token, "F1");
    const f2 = await newFolder(a.token, "F2");
    const bf = await newFolder(b.token, "BF");
    const r1 = await newResume(a.token, "in f1", { folderId: f1._id });
    const r1b = await newResume(a.token, "also in f1", { folderId: f1._id });
    const r2 = await newResume(a.token, "in f2", { folderId: f2._id });
    const rb = await newResume(b.token, "b in bf", { folderId: bf._id });

    const res = await call("DELETE", `/api/folders/${f1._id}`, { token: a.token });
    assert.equal(res.status, 200, res.text);
    assert.equal(await rawFolder(f1._id), null);
    assert.equal((await rawResume(r1._id)).folderId, null);
    assert.equal((await rawResume(r1b._id)).folderId, null);
    assert.ok(await rawResume(r1._id), "resume itself kept");
    assert.equal((await rawResume(r2._id)).folderId.toString(), f2._id);
    assert.equal((await rawResume(rb._id)).folderId.toString(), bf._id);
    assert.ok(await rawFolder(bf._id));
  });

  test("move resume into own folder → 200; into another user's folder → 400; nonexistent → 400; '' → unfiled", async () => {
    const a = await newUser();
    const b = await newUser();
    const mine = await newFolder(a.token);
    const theirs = await newFolder(b.token);
    const r = await newResume(a.token);

    const ok = await move(a.token, r._id, mine._id);
    assert.equal(ok.status, 200, ok.text);
    assert.equal((await rawResume(r._id)).folderId.toString(), mine._id);

    const foreign = await move(a.token, r._id, theirs._id);
    assert.equal(foreign.status, 400, foreign.text);
    assert.equal((await rawResume(r._id)).folderId.toString(), mine._id);

    const missing = await move(a.token, r._id, oid().toString());
    assert.equal(missing.status, 400, missing.text);

    const malformed = await move(a.token, r._id, "not-an-id");
    assert.equal(malformed.status, 400, malformed.text);
    assertCleanMessage(malformed, "malformed folderId");

    const unfile = await move(a.token, r._id, "");
    assert.equal(unfile.status, 200, unfile.text);
    assert.equal((await rawResume(r._id)).folderId, null);

    await move(a.token, r._id, mine._id);
    const unfileNull = await move(a.token, r._id, null);
    assert.equal(unfileNull.status, 200, unfileNull.text);
    assert.equal((await rawResume(r._id)).folderId, null);
  });

  test("folderId as a query operator object is rejected", async () => {
    const a = await newUser();
    const r = await newResume(a.token);
    const res = await move(a.token, r._id, { $ne: null });
    assert.equal(res.status, 400, res.text);
    assert.equal((await rawResume(r._id)).folderId, null);
  });
});
