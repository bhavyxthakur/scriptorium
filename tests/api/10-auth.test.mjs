/**
 * Auth: /api/users/register, /api/users/login, /api/users/data, /api/users/resumes
 */
import { test, describe, after } from "node:test";
import assert from "node:assert/strict";
import { call, newUser, newResume, db, closeDb, oid, uid, FULL_RESUME } from "../helpers/api.mjs";
import { assertJson, assertCleanMessage, findKey, containsBcryptHash } from "../helpers/assertions.mjs";

after(closeDb);

const freshEmail = () => `auth.${uid()}@example.test`;
const register = (body) => call("POST", "/api/users/register", { body });
const login = (body) => call("POST", "/api/users/login", { body });

describe("register", () => {
  test("success: 201, token works on /data, no password hash anywhere", async () => {
    const email = freshEmail();
    const res = await register({ name: "Alice", email, password: "secret123" });
    assert.equal(res.status, 201, res.text);
    assertJson(res);
    assert.ok(res.body.token, "token returned");
    assert.equal(res.body.user.email, email);
    assert.equal(res.body.user.name, "Alice");
    assert.equal(findKey(res.body, "password"), null, "register response must not contain password");
    assert.ok(!containsBcryptHash(res.text), "register response must not contain a bcrypt hash");

    const data = await call("GET", "/api/users/data", { token: res.body.token });
    assert.equal(data.status, 200, data.text);
    assert.equal(data.body.user.email, email);
    assert.equal(findKey(data.body, "password"), null, "/data must not contain password");
    assert.ok(!containsBcryptHash(data.text));

    const lg = await login({ email, password: "secret123" });
    assert.equal(lg.status, 200, lg.text);
    assert.equal(findKey(lg.body, "password"), null, "login must not contain password");
    assert.ok(!containsBcryptHash(lg.text));

    // stored hashed, never plain text
    const stored = await (await db()).collection("users").findOne({ email });
    assert.notEqual(stored.password, "secret123");
    assert.ok(containsBcryptHash(stored.password), "password stored as bcrypt hash");
  });

  test("resume responses never leak the owner's password hash", async () => {
    const u = await newUser();
    const r = await newResume(u.token, "Leak check", FULL_RESUME);
    await call("PUT", "/api/resumes/update", { token: u.token, body: { resumeId: r._id, resumeData: { public: true } } });
    for (const [label, res] of [
      ["/users/resumes", await call("GET", "/api/users/resumes", { token: u.token })],
      ["/resumes/get", await call("GET", `/api/resumes/get/${r._id}`, { token: u.token })],
      ["/resumes/public", await call("GET", `/api/resumes/public/${r._id}`)],
    ]) {
      assert.equal(res.status, 200, `${label}: ${res.text}`);
      assert.ok(!containsBcryptHash(res.text), `${label} leaks a bcrypt hash`);
      assert.equal(findKey(res.body, "password"), null, `${label} contains a password key`);
    }
  });

  for (const missing of ["name", "email", "password"]) {
    test(`missing ${missing} → 400`, async () => {
      const body = { name: "Bob", email: freshEmail(), password: "secret123" };
      delete body[missing];
      const res = await register(body);
      assert.equal(res.status, 400, res.text);
      assertJson(res);
      assert.ok(res.body.message);
    });
  }

  test("whitespace-only name → 400", async () => {
    const res = await register({ name: "   \t ", email: freshEmail(), password: "secret123" });
    assert.equal(res.status, 400, res.text);
  });

  test("name is stored trimmed", async () => {
    const res = await register({ name: "  Carol  ", email: freshEmail(), password: "secret123" });
    assert.equal(res.status, 201, res.text);
    assert.equal(res.body.user.name, "Carol");
  });

  test("password length boundary: 5 rejected, 6 accepted", async () => {
    const five = await register({ name: "P", email: freshEmail(), password: "12345" });
    assert.equal(five.status, 400, five.text);
    assert.match(five.body.message, /6/);
    const six = await register({ name: "P", email: freshEmail(), password: "123456" });
    assert.equal(six.status, 201, six.text);
  });

  test("non-string fields (objects / numbers) → 400 JSON, never 500", async (t) => {
    for (const body of [
      { name: { $gt: "" }, email: freshEmail(), password: "secret123" },
      { name: "N", email: freshEmail(), password: 12345678 },
      { name: "N", email: freshEmail(), password: ["a", "b", "c", "d", "e", "f"] },
      { name: "N", email: { $ne: null }, password: "secret123" },
    ]) {
      const res = await register(body);
      assert.equal(res.status, 400, `${JSON.stringify(body)} → ${res.status} ${res.text}`);
      assertJson(res);
      t.diagnostic(`${JSON.stringify({ ...body, email: typeof body.email === "string" ? "<email>" : body.email })} → "${res.body.message}"`);
    }
  });

  test("email normalisation: mixed case + spaces stored lowercase-trimmed; login in any case; duplicate across case rejected", async () => {
    const local = `Mixed.${uid()}`;
    const raw = `  ${local}@Example.TEST  `;
    const normalized = `${local.toLowerCase()}@example.test`;

    const res = await register({ name: "Case", email: raw, password: "secret123" });
    assert.equal(res.status, 201, res.text);
    assert.equal(res.body.user.email, normalized);
    const stored = await (await db()).collection("users").findOne({ _id: oid(res.body.user._id) });
    assert.equal(stored.email, normalized);

    for (const variant of [normalized, normalized.toUpperCase(), `  ${local}@EXAMPLE.test `]) {
      const lg = await login({ email: variant, password: "secret123" });
      assert.equal(lg.status, 200, `login as "${variant}": ${lg.text}`);
    }

    const dup = await register({ name: "Dup", email: normalized.toUpperCase(), password: "secret123" });
    assert.ok([400, 409].includes(dup.status), `duplicate across case: ${dup.status} ${dup.text}`);
    const count = await (await db()).collection("users").countDocuments({ email: normalized });
    assert.equal(count, 1);
  });

  test("invalid email formats are rejected with 400", async () => {
    const accepted = [];
    for (const email of ["notanemail", "a@", "@example.com", "a b@example.com", "x@y"]) {
      const res = await register({ name: "Bad", email: `${email}`, password: "secret123" });
      if (res.status !== 400) accepted.push(`${email} → ${res.status}`);
    }
    assert.deepEqual(accepted, [], `invalid emails accepted: ${accepted.join(", ")}`);
  });

  test("extremely long name (10k chars) is rejected or bounded", async () => {
    const res = await register({ name: "N".repeat(10_000), email: freshEmail(), password: "secret123" });
    if (res.status === 201) {
      assert.ok(res.body.user.name.length <= 200, `10k-char name stored verbatim (length ${res.body.user.name.length})`);
    } else {
      assert.equal(res.status, 400, res.text);
    }
  });

  test("extremely long email (10k chars) is rejected", async () => {
    const res = await register({ name: "Long", email: `${"e".repeat(10_000)}@example.test`, password: "secret123" });
    assert.equal(res.status, 400, `10k-char email → ${res.status}`);
  });

  test("mass assignment on register (_id, createdAt, extra fields) is ignored", async () => {
    const forcedId = oid();
    const email = freshEmail();
    const res = await register({
      name: "Mass",
      email,
      password: "secret123",
      _id: forcedId.toString(),
      createdAt: "2000-01-01T00:00:00.000Z",
      isAdmin: true,
      role: "admin",
    });
    assert.equal(res.status, 201, res.text);
    assert.notEqual(res.body.user._id, forcedId.toString());
    const stored = await (await db()).collection("users").findOne({ email });
    assert.notEqual(stored._id.toString(), forcedId.toString());
    assert.ok(stored.createdAt.getFullYear() > 2020, "createdAt not overridden");
    assert.equal(stored.isAdmin, undefined);
    assert.equal(stored.role, undefined);
  });

  test("concurrent registrations with the same email create exactly one account, with clean errors", async () => {
    const email = freshEmail();
    const results = await Promise.all(
      Array.from({ length: 6 }, () => register({ name: "Race", email, password: "secret123" }))
    );
    const created = results.filter((r) => r.status === 201);
    assert.equal(created.length, 1, `statuses: ${results.map((r) => r.status)}`);
    for (const r of results.filter((r) => r.status !== 201)) {
      assert.ok([400, 409].includes(r.status), r.text);
      assertCleanMessage(r, "duplicate race");
    }
    assert.equal(await (await db()).collection("users").countDocuments({ email }), 1);
  });
});

describe("login", () => {
  test("wrong password vs unknown email return the same status and message (no enumeration)", async () => {
    const u = await newUser();
    const wrongPw = await login({ email: u.email, password: "wrong-password" });
    const unknown = await login({ email: freshEmail(), password: "wrong-password" });
    assert.equal(wrongPw.status, unknown.status);
    assert.ok([400, 401].includes(wrongPw.status), wrongPw.text);
    assert.equal(wrongPw.body.message, unknown.body.message);
    assert.equal(wrongPw.body.token, undefined);
  });

  test("missing email or password → 400", async () => {
    assert.equal((await login({ password: "x" })).status, 400);
    assert.equal((await login({ email: freshEmail() })).status, 400);
    assert.equal((await login({})).status, 400);
  });

  test("NoSQL injection payloads never log in and never 500", async () => {
    const u = await newUser();
    const payloads = [
      { email: { $ne: null }, password: { $ne: null } },
      { email: { $gt: "" }, password: { $gt: "" } },
      { email: "x@y.z", password: { $gt: "" } },
      { email: u.email, password: { $gt: "" } },
      { email: u.email, password: { $ne: "nope" } },
      { email: { $regex: ".*" }, password: u.password },
      { email: [u.email], password: u.password },
      { email: u.email, password: [u.password] },
    ];
    for (const body of payloads) {
      const res = await login(body);
      const label = JSON.stringify(body);
      assert.ok(res.status < 500, `${label} → ${res.status}`);
      assert.notEqual(res.status, 200, `${label} logged in!`);
      assert.equal(res.body?.token, undefined, `${label} returned a token`);
      assertJson(res, label);
      assertCleanMessage(res, label);
    }
  });

  test("malformed JSON body → 400 JSON error (not an HTML page)", async () => {
    for (const path of ["/api/users/login", "/api/users/register"]) {
      const res = await call("POST", path, { raw: "{bad json", headers: { "Content-Type": "application/json" } });
      assert.equal(res.status, 400, res.text.slice(0, 200));
      assertJson(res, `${path} malformed JSON`);
      assert.doesNotMatch(res.text, /<html|<pre>|at \S+ \(/i, "must not return an HTML page / stack trace");
    }
  });

  test("[low] non-JSON body (text/plain or no body) → 400 with a clean JSON message (no JS TypeError text)", async () => {
    for (const path of ["/api/users/login", "/api/users/register"]) {
      const text = await call("POST", path, { raw: "email=a@b.c&password=x", headers: { "Content-Type": "text/plain" } });
      assert.equal(text.status, 400, text.text);
      assertJson(text);
      assertCleanMessage(text, `${path} text/plain`);
      const empty = await call("POST", path);
      assert.equal(empty.status, 400, empty.text);
      assertJson(empty);
      assertCleanMessage(empty, `${path} empty body`);
    }
  });

  test("brute force: 30 rapid wrong-password attempts trigger rate limiting / lockout (429)", async (t) => {
    const u = await newUser();
    const statuses = [];
    for (let i = 0; i < 30; i++) {
      const res = await login({ email: u.email, password: `wrong-${i}` });
      statuses.push(res.status);
    }
    const tally = statuses.reduce((acc, s) => ({ ...acc, [s]: (acc[s] || 0) + 1 }), {});
    t.diagnostic(`status tally for 30 wrong attempts: ${JSON.stringify(tally)}`);
    assert.ok(statuses.includes(429), `no rate limiting after 30 failed logins (statuses: ${JSON.stringify(tally)})`);
  });
});
