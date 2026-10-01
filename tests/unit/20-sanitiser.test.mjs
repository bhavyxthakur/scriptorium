/**
 * Unit: the server's input sanitiser (buildResumeUpdate) and validation helpers.
 *
 * buildResumeUpdate is the only path from request data into a resume document,
 * so it is attacked directly here: operator injection at any depth, prototype
 * pollution, wrong types, extreme nesting and size. Calls that would need the
 * database (folderId) are avoided.
 */
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { buildResumeUpdate } from "../../server/controllers/resumeController.js";
import { HttpError } from "../../server/utils/httpError.js";
import {
  cleanString,
  hasOperatorKeys,
  isEmail,
  isHexColor,
  isObjectId,
  isPlainObject,
  normalizeEmail,
} from "../../server/utils/validate.js";

const USER = "507f1f77bcf86cd799439011";

/** Expect a 400 HttpError (never a TypeError / RangeError that would become a 500). */
const rejects400 = async (data, label) => {
  await assert.rejects(buildResumeUpdate(data, USER), (e) => {
    assert.ok(e instanceof HttpError, `${label}: expected HttpError, got ${e?.constructor?.name}: ${e?.message}`);
    assert.equal(e.status, 400, label);
    return true;
  });
};

describe("buildResumeUpdate — accepted input", () => {
  test("nothing to update gives an empty $set", async () => {
    assert.deepEqual(await buildResumeUpdate(undefined, USER), {});
    assert.deepEqual(await buildResumeUpdate(null, USER), {});
    assert.deepEqual(await buildResumeUpdate({}, USER), {});
  });

  test("title: trimmed, numbers coerced, blank → default, 120 is the limit", async () => {
    assert.equal((await buildResumeUpdate({ title: "  CV  " }, USER)).title, "CV");
    assert.equal((await buildResumeUpdate({ title: 2026 }, USER)).title, "2026");
    assert.equal((await buildResumeUpdate({ title: "   " }, USER)).title, "Untitled Resume");
    assert.equal((await buildResumeUpdate({ title: "x".repeat(120) }, USER)).title.length, 120);
    await rejects400({ title: "x".repeat(121) }, "121-char title");
  });

  test("skills: trimmed, blanks dropped, case-insensitive duplicates removed, order kept", async () => {
    const { skills } = await buildResumeUpdate({ skills: ["React", " react ", "", "  ", "Node.js", "REACT", "node.js", "Go"] }, USER);
    assert.deepEqual(skills, ["React", "Node.js", "Go"]);
  });

  test("skills: 5,000 entries are handled quickly", async () => {
    const many = Array.from({ length: 5000 }, (_, i) => `Skill ${i % 2500}`);
    const start = Date.now();
    const { skills } = await buildResumeUpdate({ skills: many }, USER);
    assert.equal(skills.length, 2500);
    assert.ok(Date.now() - start < 500, "dedupe should be linear");
  });

  test("personal_info is applied field by field (dotted paths), unknown fields ignored", async () => {
    const set = await buildResumeUpdate({ personal_info: { full_name: "Jane", phone: null, isAdmin: true } }, USER);
    assert.deepEqual(set, { "personal_info.full_name": "Jane", "personal_info.phone": "" });
  });

  test("section entries keep only known fields; ids are kept only when valid", async () => {
    const set = await buildResumeUpdate(
      {
        experience: [
          { _id: USER, company: "Acme", is_current: true, salary: 1e9, userId: "x" },
          { _id: "not-an-id", company: "Globex" },
        ],
      },
      USER,
    );
    assert.deepEqual(set.experience, [{ _id: USER, company: "Acme", is_current: true }, { company: "Globex" }]);
  });

  test("certification dates: month string kept, empty → null", async () => {
    const set = await buildResumeUpdate({ certification: [{ issue_date: "2025-03" }, { issue_date: "" }] }, USER);
    assert.deepEqual(set.certification, [{ issue_date: "2025-03" }, { issue_date: null }]);
  });

  test("hostile links are emptied in every link field", async () => {
    const bad = "java\tscript:alert(1)";
    const set = await buildResumeUpdate(
      {
        personal_info: { linkedin: bad, github: bad, website: bad, image: bad },
        project: [{ link: bad }],
        certification: [{ credential_url: bad }],
      },
      USER,
    );
    for (const key of ["linkedin", "github", "website", "image"]) assert.equal(set[`personal_info.${key}`], "", key);
    assert.equal(set.project[0].link, "");
    assert.equal(set.certification[0].credential_url, "");
  });

  test("text fields keep unicode exactly (emoji, RTL, CJK, combining marks)", async () => {
    const text = "Développeuse 👩🏽‍💻 — مهندسة · 工程师 · é";
    const set = await buildResumeUpdate({ title: text, professional_summary: text }, USER);
    assert.equal(set.title, text);
    assert.equal(set.professional_summary, text);
  });
});

describe("buildResumeUpdate — rejected input", () => {
  const cases = [
    [[], "array instead of object"],
    ["string", "string instead of object"],
    [{ $set: { userId: "x" } }, "top-level operator"],
    [{ personal_info: { $where: "1" } }, "nested operator"],
    [{ experience: [{ company: { $gt: "" } }] }, "operator inside a list entry"],
    [{ a: { b: { c: { d: [{ e: { $ne: 1 } }] } } } }, "operator hidden deep in an unknown field"],
    [{ title: { toString: "x" } }, "title as object"],
    [{ public: "true" }, "public as string"],
    [{ template: "" }, "empty template"],
    [{ template: "x".repeat(51) }, "51-char template id"],
    [{ font_family: 7 }, "font as number"],
    [{ accent_color: "red" }, "named colour"],
    [{ accent_color: "#12345g" }, "invalid hex"],
    [{ accent_color: "#1234567" }, "7-digit hex"],
    [{ professional_summary: ["a"] }, "summary as array"],
    [{ skills: "React, Node" }, "skills as string"],
    [{ skills: ["ok", 5] }, "non-string skill"],
    [{ personal_info: [] }, "personal_info as array"],
    [{ personal_info: { email: 5 } }, "personal_info field as number"],
    [{ experience: {} }, "section as object"],
    [{ experience: ["Acme"] }, "section entry as string"],
    [{ experience: [null] }, "section entry null"],
    [{ experience: [{ is_current: "yes" }] }, "boolean as string"],
    [{ certification: [{ issue_date: "not a date" }] }, "unparseable date"],
    [{ certification: [{ issue_date: 20240301 }] }, "date as number"],
  ];
  for (const [data, label] of cases) {
    test(`${label} → 400`, () => rejects400(data, label));
  }

  test("100,000-level nesting is rejected cleanly (no stack overflow)", async () => {
    let deep = {};
    const root = { extra: deep };
    for (let i = 0; i < 100_000; i++) deep = deep.n = {};
    deep.$where = "1";
    await rejects400(root, "deep nesting with an operator at the bottom");
  });
});

describe("prototype pollution", () => {
  test('"__proto__" and "constructor" keys from JSON never reach the update or Object.prototype', async () => {
    const data = JSON.parse(
      '{"__proto__":{"polluted":true,"public":true},"constructor":{"prototype":{"polluted":true}},"personal_info":{"__proto__":{"full_name":"x"}},"title":"ok"}',
    );
    const set = await buildResumeUpdate(data, USER);
    assert.deepEqual(set, { title: "ok" });
    assert.equal({}.polluted, undefined, "Object.prototype was polluted");
    assert.equal(Object.prototype.public, undefined);
  });
});

describe("validation helpers", () => {
  test("isEmail", () => {
    for (const ok of ["a@b.co", "first.last+tag@sub.example.test", "üñí@例え.テスト"]) assert.ok(isEmail(ok), ok);
    for (const bad of ["", "a@b", "a@b.c", "@b.co", "a@.co", "a b@c.co", "a@b .co", "a@@b.co", `${"a".repeat(250)}@b.co`, null, 5, {}])
      assert.ok(!isEmail(bad), String(bad));
  });

  test("normalizeEmail / cleanString never throw on odd input", () => {
    assert.equal(normalizeEmail("  Jane@Example.COM "), "jane@example.com");
    assert.equal(cleanString("  x  "), "x");
    for (const v of [null, undefined, 1, {}, [], true]) {
      assert.equal(normalizeEmail(v), "");
      assert.equal(cleanString(v), "");
    }
  });

  test("isHexColor", () => {
    for (const ok of ["#fff", "#FFF", "#1e3a8a", "#ABCDEF"]) assert.ok(isHexColor(ok), ok);
    for (const bad of ["fff", "#ffff", "#12345g", "#1e3a8a ", " #1e3a8a", "red", "", null]) assert.ok(!isHexColor(bad), String(bad));
  });

  test("isObjectId accepts only 24-hex strings or 12-byte strings, never objects", () => {
    assert.ok(isObjectId(USER));
    for (const bad of [{ $gt: "" }, ["507f1f77bcf86cd799439011"], 123, null, "xyz", ""]) assert.ok(!isObjectId(bad), JSON.stringify(bad));
  });

  test("isPlainObject", () => {
    assert.ok(isPlainObject({}));
    for (const bad of [null, [], new Date(), Object.create(null), "x", 1]) assert.ok(!isPlainObject(bad));
  });

  test("hasOperatorKeys finds $-keys at any depth, in objects and arrays", () => {
    assert.ok(!hasOperatorKeys({ a: [{ b: "$not-a-key" }] }), "a $ in a value is fine");
    assert.ok(hasOperatorKeys([[[{ $x: 1 }]]]));
    assert.ok(hasOperatorKeys({ a: { b: [1, 2, { c: { $d: 1 } }] } }));
  });
});
