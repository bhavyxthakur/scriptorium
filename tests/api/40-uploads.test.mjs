/**
 * Profile-photo upload via PUT /api/resumes/update (multipart field "image").
 * ImageKit is NOT configured in the test environment, so every upload that
 * reaches the provider must fail cleanly.
 */
import { test, describe, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { call, newUser, newResume, db, closeDb, oid, FULL_RESUME } from "../helpers/api.mjs";
import { assertJson } from "../helpers/assertions.mjs";

after(closeDb);

// The API is spawned with a minimal env (no TEMP/TMP/TMPDIR), so its os.tmpdir()
// is %SystemRoot%\temp on Windows and /tmp elsewhere.
const SERVER_TMP =
  process.platform === "win32" ? path.join(process.env.SystemRoot || "C:\\Windows", "temp") : "/tmp";

const MULTER_NAME = /^[0-9a-f]{32}$/;

/** Map of multer-style temp files (name → size), or null if the dir cannot be listed. */
const listTemp = () => {
  try {
    const out = new Map();
    for (const name of fs.readdirSync(SERVER_TMP)) {
      if (!MULTER_NAME.test(name)) continue;
      try {
        out.set(name, fs.statSync(path.join(SERVER_TMP, name)).size);
      } catch {
        /* vanished */
      }
    }
    return out;
  } catch (error) {
    return { error };
  }
};

const PNG_1PX = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
);

const photoForm = (resumeId, resumeData, file, { field = "image", name = "photo.png", type = "image/png" } = {}) => {
  const form = new FormData();
  if (resumeId) form.append("resumeId", resumeId);
  if (resumeData) form.append("resumeData", JSON.stringify(resumeData));
  if (file) form.append(field, new Blob([file], { type }), name);
  return form;
};

const rawResume = async (id) => (await db()).collection("resumes").findOne({ _id: oid(id) });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

describe("image upload without ImageKit configured", () => {
  test("unauthenticated multipart upload → 401", async () => {
    const res = await call("PUT", "/api/resumes/update", { form: photoForm(oid().toString(), {}, PNG_1PX) });
    assert.equal(res.status, 401, res.text);
    assertJson(res);
  });

  test("authenticated upload → the text is saved, the failed photo comes back as a warning (no crash)", async () => {
    const u = await newUser();
    const r = await newResume(u.token, "Photo", FULL_RESUME);
    const before = await rawResume(r._id);
    const res = await call("PUT", "/api/resumes/update", {
      token: u.token,
      form: photoForm(r._id, { ...FULL_RESUME, title: "Changed with photo" }, PNG_1PX),
    });
    // A photo failure must not discard the user's typing: 200 + warning.
    assert.equal(res.status, 200, res.text);
    assertJson(res);
    assert.match(res.body.warning, /photo uploads are not configured/i);
    assert.equal(res.body.resume.title, "Changed with photo");
    const after = await rawResume(r._id);
    assert.equal(after.title, "Changed with photo", "text fields were not saved");
    assert.equal(after.personal_info.image, before.personal_info.image, "photo must be unchanged");
    // the API is still healthy afterwards
    assert.equal((await call("GET", "/api/health")).status, 200);
  });

  test("the size limit is 4 MB (under Vercel's 4.5 MB request limit) and says so", async () => {
    const u = await newUser();
    const r = await newResume(u.token);
    const res = await call("PUT", "/api/resumes/update", {
      token: u.token,
      form: photoForm(r._id, {}, Buffer.alloc(4 * 1024 * 1024 + 1, 0x41)),
    });
    assert.equal(res.status, 413, res.text);
    assert.match(res.body.message, /maximum 4 MB/);
  });

  test("non-image files are rejected by type before any upload attempt", async () => {
    const u = await newUser();
    const r = await newResume(u.token);
    const cases = [
      { label: "text/plain named x.png", file: Buffer.from("just some text, not an image"), opts: { name: "x.png", type: "text/plain" } },
      { label: "PE executable", file: Buffer.concat([Buffer.from("MZ\x90\x00"), Buffer.alloc(512)]), opts: { name: "x.exe", type: "application/x-msdownload" } },
      { label: "HTML document", file: Buffer.from("<script>alert(1)</script>"), opts: { name: "x.html", type: "text/html" } },
    ];
    const failures = [];
    for (const { label, file, opts } of cases) {
      const res = await call("PUT", "/api/resumes/update", { token: u.token, form: photoForm(r._id, {}, file, opts) });
      const msg = res.body?.message || res.text;
      const rejectedByType = [400, 415, 422].includes(res.status) && !/not configured/i.test(msg);
      if (!rejectedByType) failures.push(`${label} → ${res.status} "${msg.slice(0, 100)}"`);
    }
    assert.deepEqual(failures, [], `non-image uploads not rejected by type:\n  ${failures.join("\n  ")}`);
  });

  test("15 MB upload is rejected by a size limit (413/400)", { timeout: 60_000 }, async () => {
    const u = await newUser();
    const r = await newResume(u.token);
    const big = Buffer.alloc(15 * 1024 * 1024, 0x41);
    const res = await call("PUT", "/api/resumes/update", { token: u.token, form: photoForm(r._id, {}, big) });
    const msg = res.body?.message || res.text;
    assert.ok(
      [400, 413].includes(res.status) && /too large|size|limit/i.test(msg),
      `15 MB file not rejected by a size limit: ${res.status} "${msg.slice(0, 120)}"`
    );
    assertJson(res);
  });

  test("file under an unexpected field name → clean 400 JSON (not an HTML 500)", async () => {
    const u = await newUser();
    const r = await newResume(u.token);
    const res = await call("PUT", "/api/resumes/update", {
      token: u.token,
      form: photoForm(r._id, {}, PNG_1PX, { field: "photo" }),
    });
    assert.equal(res.status, 400, `${res.status} ${res.text.slice(0, 200)}`);
    assertJson(res);
  });

  test("failed uploads do not leave multer temp files behind", { timeout: 90_000 }, async (t) => {
    const u = await newUser();
    const r = await newResume(u.token);
    const upload = (buf) => call("PUT", "/api/resumes/update", { token: u.token, form: photoForm(r._id, {}, buf) });
    const before = listTemp();

    if (!before.error) {
      // Direct check: unique, recognisable sizes so unrelated temp files can't confuse it.
      const sizes = [123_457, 234_571];
      for (const size of sizes) await upload(Buffer.alloc(size, 1));
      await sleep(300);
      const after = listTemp();
      const leftovers = [...after].filter(([name, size]) => !before.has(name) && sizes.includes(size));
      t.diagnostic(`temp dir ${SERVER_TMP}: ${leftovers.length} leftover upload file(s)`);
      assert.deepEqual(leftovers, [], `multer temp files left behind: ${leftovers.map(([n, s]) => `${n} (${s} B)`).join(", ")}`);
      return;
    }

    // The server's temp dir (e.g. C:\Windows\Temp) is write-only for this account,
    // so fall back to free-space accounting on that volume.
    t.diagnostic(`${SERVER_TMP} not listable (${before.error.code}); using free-space accounting instead`);
    if (!fs.statfsSync) return t.skip("fs.statfsSync unavailable");
    const volume = path.parse(SERVER_TMP).root || SERVER_TMP;
    const free = () => {
      const s = fs.statfsSync(volume);
      return s.bavail * s.bsize;
    };
    const MB = 1024 * 1024;
    const total = 3 * 8 * MB;
    // baseline drift over a comparable idle interval
    const b0 = free();
    await sleep(1500);
    const drift = Math.abs(b0 - free());
    const f0 = free();
    for (let i = 0; i < 3; i++) await upload(Buffer.alloc(8 * MB, i + 1));
    await sleep(800);
    const drop = f0 - free();
    t.diagnostic(
      `volume ${volume}: free space dropped ${(drop / MB).toFixed(1)} MB after ${total / MB} MB of failed uploads (idle drift ${(drift / MB).toFixed(1)} MB)`
    );
    assert.ok(
      drop - drift < total * 0.8,
      `~${(drop / MB).toFixed(1)} MB of disk consumed by ${total / MB} MB of FAILED uploads: multer temp files are never deleted`
    );
  });
});
