/**
 * Unit: project-wide consistency checks.
 *
 * Claims made on the landing page and README must match the real registries,
 * every font offered for resumes must actually be loaded, every template must
 * exist, and the AI error messages must say what to fix.
 */
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { aiErrorMessage } from "../../server/configs/ai.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (p) => readFileSync(path.join(ROOT, p), "utf8");

// design.js imports JSX templates, so it is read as text rather than imported.
const design = read("client/src/configs/design.js");
const block = (name) => design.slice(design.indexOf(`export const ${name} = [`), design.indexOf("];", design.indexOf(`export const ${name} = [`)));
const TEMPLATE_IDS = [...block("TEMPLATES").matchAll(/id: "([^"]+)"/g)].map((m) => m[1]);
const FONT_NAMES = [...block("FONTS").matchAll(/name: "([^"]+)"/g)].map((m) => m[1]);
const ACCENTS = [...block("ACCENTS").matchAll(/value: "([^"]+)"/g)].map((m) => m[1]);

describe("design registry", () => {
  test("template ids are unique and every template component file exists", () => {
    assert.equal(new Set(TEMPLATE_IDS).size, TEMPLATE_IDS.length, "duplicate template id");
    for (const [, name, file] of design.matchAll(/import (\w+Template) from "\.\.\/templates\/(\w+)";/g)) {
      assert.ok(existsSync(path.join(ROOT, "client/src/templates", `${file}.jsx`)), `${name} file missing`);
    }
  });

  test("every resume font is loaded by the Google Fonts link in index.html", () => {
    const html = read("client/index.html");
    for (const font of FONT_NAMES) assert.ok(html.includes(`family=${font.replaceAll(" ", "+")}`), `${font} is not loaded`);
  });

  test("preset accents are lowercase 6-digit hex (DesignPanel compares lowercase values)", () => {
    for (const value of ACCENTS) assert.match(value, /^#[0-9a-f]{6}$/, value);
    assert.equal(new Set(ACCENTS).size, ACCENTS.length, "duplicate accent");
  });

  test("the landing page counts match the registry", () => {
    const features = read("client/src/components/home/Features.jsx");
    assert.match(features, new RegExp(`${TEMPLATE_IDS.length} templates`), "template count");
    assert.match(features, new RegExp(`${ACCENTS.length} preset accent colours`), "accent count");
    assert.match(features, new RegExp(`${FONT_NAMES.length} typefaces`), "font count");
  });
});

describe("landing page wording", () => {
  test('account actions say "Log in" and "Sign up" (no "Get started" / "Sign in")', () => {
    const files = [
      "client/src/components/ui/animated-hero.jsx",
      "client/src/components/home/SiteNav.jsx",
      "client/src/components/home/CallToAction.jsx",
      "client/src/components/home/Footer.jsx",
      "client/src/pages/Login.jsx",
      "client/src/components/layout/Navbar.jsx",
    ];
    for (const file of files) {
      const code = read(file).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ""); // ignore comments
      assert.doesNotMatch(code, /Get started|Sign in|Sign out/, file);
    }
  });

  test("every in-page link on the landing page has a matching section id", () => {
    const sources = ["SiteNav", "Footer", "EnhancerSpotlight", "Features", "HowItWorks", "TemplatesShowcase", "WorkspaceShowcase"]
      .map((n) => read(`client/src/components/home/${n}.jsx`))
      .concat(read("client/src/components/ui/animated-hero.jsx"))
      .join("\n");
    const ids = new Set([...sources.matchAll(/id="([\w-]+)"/g)].map((m) => m[1]));
    for (const [, anchor] of sources.matchAll(/href[=:]\s*"#([\w-]+)"/g)) assert.ok(ids.has(anchor), `#${anchor} has no section`);
  });
});

describe("AI error messages", () => {
  const err = (status, extra = {}) => ({ status, error: { error: { message: "detail", ...extra } } });

  test("each failure explains what to fix", () => {
    assert.match(aiErrorMessage(err(401)), /GROQ_API_KEY/);
    assert.match(aiErrorMessage(err(400, { code: "invalid_api_key" })), /GROQ_API_KEY/);
    assert.match(aiErrorMessage(err(403)), /denied/);
    assert.match(aiErrorMessage(err(404)), /model is not available/);
    assert.match(aiErrorMessage(err(400, { code: "model_decommissioned" })), /GROQ_MODEL/);
    assert.match(aiErrorMessage(err(413)), /too large/);
    assert.match(aiErrorMessage(err(429)), /rate limit/);
    assert.match(aiErrorMessage(err(503)), /try again/);
    assert.match(aiErrorMessage({ message: "fetch failed" }), /Could not reach Groq/);
  });

  test("odd error shapes never throw", () => {
    for (const e of [undefined, null, {}, "boom", { status: 400 }, { error: null }]) assert.equal(typeof aiErrorMessage(e), "string");
  });
});
