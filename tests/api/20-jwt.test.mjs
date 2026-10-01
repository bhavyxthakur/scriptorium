/**
 * JWT / auth middleware behaviour across protected routes.
 */
import { test, describe, after } from "node:test";
import assert from "node:assert/strict";
import { call, newUser, newResume, signToken, db, closeDb, oid } from "../helpers/api.mjs";
import { assertJson } from "../helpers/assertions.mjs";

after(closeDb);

const PROTECTED = [
  ["GET", "/api/users/data"],
  ["GET", "/api/users/resumes"],
  ["POST", "/api/resumes/create"],
  ["PUT", "/api/resumes/update"],
  ["GET", `/api/resumes/get/${oid()}`],
  ["DELETE", `/api/resumes/delete/${oid()}`],
  ["POST", `/api/resumes/duplicate/${oid()}`],
  ["GET", "/api/folders"],
  ["POST", "/api/folders"],
  ["PUT", `/api/folders/${oid()}`],
  ["DELETE", `/api/folders/${oid()}`],
  ["POST", "/api/ai/analyze"],
  ["POST", "/api/ai/enhance-pro-sum"],
  ["POST", "/api/ai/enhance-job-desc"],
  ["POST", "/api/ai/upload-resume"],
];

const b64url = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");

describe("auth middleware rejects bad credentials on every protected route", () => {
  const cases = {
    "missing token": undefined,
    "garbage token": "not-a-jwt",
    "different secret": signToken({ userId: oid().toString() }, { expiresIn: "7d" }, "some-other-secret"),
    "expired token": signToken({ userId: oid().toString() }, { expiresIn: -10 }),
    "alg none token": `${b64url({ alg: "none", typ: "JWT" })}.${b64url({ userId: oid().toString() })}.`,
  };
  for (const [label, token] of Object.entries(cases)) {
    test(`${label} → 401 JSON`, async () => {
      for (const [method, path] of PROTECTED) {
        const res = await call(method, path, { token, body: method === "GET" ? undefined : {} });
        assert.equal(res.status, 401, `${label}: ${method} ${path} → ${res.status} ${res.text}`);
        assertJson(res, `${method} ${path}`);
      }
    });
  }

  test("tampered payload (valid signature from another token) → 401", async () => {
    const u = await newUser();
    const [h, , s] = u.token.split(".");
    const forged = `${h}.${b64url({ userId: oid().toString(), iat: Math.floor(Date.now() / 1000) })}.${s}`;
    const res = await call("GET", "/api/users/data", { token: forged });
    assert.equal(res.status, 401, res.text);
  });
});

describe("token format", () => {
  test("raw token (what the bundled client sends) is accepted", async () => {
    const u = await newUser();
    const res = await call("GET", "/api/users/data", { token: u.token });
    assert.equal(res.status, 200, res.text);
  });

  test('standard "Bearer <token>" Authorization header is accepted', async () => {
    const u = await newUser();
    const res = await call("GET", "/api/users/data", { token: `Bearer ${u.token}` });
    assert.equal(res.status, 200, `Bearer token → ${res.status} ${res.text}`);
  });
});

describe("tokens for users that no longer exist", () => {
  test("deleted user: /data → 401/404", async () => {
    const u = await newUser();
    await (await db()).collection("users").deleteOne({ _id: oid(u.user._id) });
    const res = await call("GET", "/api/users/data", { token: u.token });
    assert.ok([401, 404].includes(res.status), `${res.status} ${res.text}`);
  });

  test("deleted user: creating a resume is rejected and no orphan resume is stored", async () => {
    const u = await newUser();
    await (await db()).collection("users").deleteOne({ _id: oid(u.user._id) });
    const res = await call("POST", "/api/resumes/create", { token: u.token, body: { title: "Orphan" } });
    const orphans = await (await db()).collection("resumes").countDocuments({ userId: oid(u.user._id) });
    assert.ok([401, 404].includes(res.status), `create with deleted user's token → ${res.status}`);
    assert.equal(orphans, 0, "an orphan resume was created for a deleted user");
  });

  test("deleted user: creating a folder is rejected and no orphan folder is stored", async () => {
    const u = await newUser();
    await (await db()).collection("users").deleteOne({ _id: oid(u.user._id) });
    const res = await call("POST", "/api/folders", { token: u.token, body: { name: "Orphan" } });
    const orphans = await (await db()).collection("folders").countDocuments({ userId: oid(u.user._id) });
    assert.ok([401, 404].includes(res.status), `create folder with deleted user's token → ${res.status}`);
    assert.equal(orphans, 0, "an orphan folder was created for a deleted user");
  });

  test("(diagnostic) deleted user's token and their leftover resumes", async (t) => {
    const u = await newUser();
    const r = await newResume(u.token, "Before deletion");
    await (await db()).collection("users").deleteOne({ _id: oid(u.user._id) });
    const res = await call("GET", `/api/resumes/get/${r._id}`, { token: u.token });
    t.diagnostic(`GET own resume after account deletion → ${res.status} (stateless JWT: no user lookup in middleware)`);
  });
});
