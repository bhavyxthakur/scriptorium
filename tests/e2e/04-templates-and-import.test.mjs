/**
 * E2E: every template renders hostile and messy data safely, the PDF import
 * flow (pdf.js loads on demand; scanned and non-PDF files are handled), and
 * the AI pages explain a missing AI key instead of failing silently.
 *
 * The hostile resumes are written straight into the test database, bypassing
 * the API's own link filter, to prove the browser-side defence works on its own.
 */
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { launch, openPage, snap, toast, WEB } from "../helpers/browser.mjs";
import { closeDb, db, FULL_RESUME, newResume, newUser, oid } from "../helpers/api.mjs";

let browser;
before(async () => (browser = await launch()));
after(async () => {
  await browser?.close();
  await closeDb();
});

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const design = readFileSync(path.join(ROOT, "client/src/configs/design.js"), "utf8");
const TEMPLATE_IDS = [...design.slice(design.indexOf("export const TEMPLATES"), design.indexOf("];")).matchAll(/id: "([^"]+)"/g)].map((m) => m[1]);

const XSS = "document.title='XSS'";

/** Insert a public resume directly into MongoDB (no API sanitising). */
const plantResume = async (userId, template) => {
  const now = new Date();
  const { insertedId } = await (await db()).collection("resumes").insertOne({
    userId: oid(userId),
    folderId: null,
    title: `Planted ${template}`,
    public: true,
    template,
    resume_type: "fresher",
    accent_color: "#1e3a8a",
    font_family: "inter",
    professional_summary: "Summary <img src=x onerror=\"document.title='XSS'\"> & more",
    skills: ["React", "<script>document.title='XSS'</script>"],
    achievements: ["Won the <b>national</b> hackathon"],
    links: [
      { label: "LeetCode", url: "leetcode.com/u/jane" },
      { label: "Trap", url: `\u0002javascript:${XSS}` },
    ],
    personal_info: {
      image: "",
      full_name: "Jane <b>Doe</b>",
      profession: "Engineer",
      email: "jane@example.test",
      phone: "+1 555",
      location: "Remote",
      linkedin: "http://linkedin.com/in/jane",
      github: "github.com/jane",
      website: `java\tscript:${XSS}`,
    },
    experience: [
      { company: "Acme", position: "Dev", start_date: "2020", end_date: "Present", description: "Line one\nLine two", is_current: false },
      { company: "Globex", position: "Intern", start_date: "2024-03", end_date: "", description: "", is_current: true },
    ],
    project: [{ name: "Trap", type: "x", description: "y", link: `\u0001javascript:${XSS}` }],
    education: [{ institution: "Uni", degree: "BSc", field: "CS", graduation_date: "Jan 2021", gpa: "" }],
    certification: [{ certificate_name: "Cert", issuer: "Org", issue_date: new Date("2024-03-01T00:00:00Z"), credential_url: `JAVASCRIPT:${XSS}`, description: "" }],
    createdAt: now,
    updatedAt: now,
  });
  return insertedId.toString();
};

describe("templates render hostile and messy data safely", () => {
  test(`registry has templates to check (${TEMPLATE_IDS.length})`, () => assert.ok(TEMPLATE_IDS.length >= 8));

  for (const template of TEMPLATE_IDS) {
    test(`${template}: no script runs, links are safe and correct, dates are readable`, async () => {
      const user = await newUser();
      const id = await plantResume(user.user._id, template);
      const { page, context, errors } = await openPage(browser, { path: `/view/${id}` });
      try {
        await page.getByText("Jane <b>Doe</b>").first().waitFor();
        await page.waitForTimeout(300);
        const text = await page.locator("#root").innerText();
        const hrefs = await page.locator("a[href]").evaluateAll((as) => as.map((a) => a.getAttribute("href")));

        assert.notEqual(await page.title(), "XSS", "script executed");
        assert.equal(await page.locator("#root b, #root script, #root img[src=x]").count(), 0, "HTML from resume text was rendered as markup");
        assert.deepEqual(hrefs.filter((h) => /script|data:/i.test(h.replace(/[\u0000- ]/g, ""))), [], "dangerous href rendered");
        assert.ok(!hrefs.some((h) => /https:\/\/http/i.test(h)), `doubled scheme in ${hrefs}`);
        assert.ok(hrefs.includes("http://linkedin.com/in/jane"), `http link kept as typed: ${hrefs}`);
        assert.ok(hrefs.includes("https://github.com/jane"), `scheme-less link made absolute: ${hrefs}`);
        assert.doesNotMatch(text, /Invalid Date|NaN|undefined/, "broken text on the page");
        assert.match(text, /Mar 2024/, "month dates formatted");
        assert.match(text, /2020/, "free-form date shown as typed");
        assert.ok(hrefs.includes("https://leetcode.com/u/jane"), `extra link rendered and clickable: ${hrefs}`);
        // Profiles appear as clickable names, not raw addresses.
        assert.equal(await page.locator("#resume-preview").getByRole("link", { name: "LinkedIn", exact: true }).first().getAttribute("href"), "http://linkedin.com/in/jane");
        assert.equal(await page.locator("#resume-preview").getByRole("link", { name: "GitHub", exact: true }).first().getAttribute("href"), "https://github.com/jane");
        assert.doesNotMatch(text, /linkedin\.com|github\.com/, "raw profile addresses shown");
        const underlined = await page.locator("#resume-preview a[href]").first().evaluate((a) => getComputedStyle(a).textDecorationLine);
        assert.equal(underlined, "underline", "links look clickable");
        assert.match(text, /LeetCode/);
        assert.match(text, /Won the <b>national<\/b> hackathon/, "achievements shown as plain text");
        assert.match(text, /objective/i, "fresher resumes show an objective heading");
        assert.deepEqual(errors, [], "console errors");
      } catch (e) {
        await snap(page, `template-${template}`);
        throw e;
      } finally {
        await context.close();
      }
    });
  }
});

describe("PDF import", () => {
  /** Make a PDF with Playwright's print-to-PDF; empty `html` gives a text-less page. */
  const makePdf = async (html) => {
    const ctx = await browser.newContext();
    const p = await ctx.newPage();
    await p.setContent(html || "<html><body style='background:#fff'><div style='width:200px;height:200px;background:#ccc'></div></body></html>");
    const pdf = await p.pdf({ format: "A4" });
    await ctx.close();
    return pdf;
  };

  const openUpload = async (token) => {
    const opened = await openPage(browser, { token, path: "/app" });
    await opened.page.getByRole("heading", { name: /Welcome back/ }).waitFor();
    await opened.page.getByRole("button", { name: "Upload PDF" }).first().click();
    await opened.page.getByRole("dialog", { name: "Upload an existing resume" }).waitFor();
    return opened;
  };

  test("a text PDF is read in the browser and sent for import; with no AI key the error is explained", async () => {
    const user = await newUser();
    const pdf = await makePdf("<h1>Kubernetes Wizard</h1><p>Experience: Acme Corp, 2021–2024. Skills: Go, Rust.</p>");
    const { page, context } = await openUpload(user.token);
    try {
      await page.locator('input[type="file"]').setInputFiles({ name: "My CV.pdf", mimeType: "application/pdf", buffer: pdf });
      assert.equal(await page.getByRole("dialog").getByLabel("Title").inputValue(), "My CV", "title taken from the file name");
      const request = page.waitForRequest((r) => r.url().endsWith("/api/ai/upload-resume"));
      await page.getByRole("button", { name: "Import resume" }).click();
      const sent = JSON.parse((await request).postData());
      assert.match(sent.resumeText, /Kubernetes Wizard/, "PDF text extracted by pdf.js");
      assert.equal(sent.title, "My CV");
      assert.match(await toast(page, "GROQ_API_KEY"), /not configured/);
    } catch (e) {
      await snap(page, "pdf-import");
      throw e;
    } finally {
      await context.close();
    }
  });

  test("a scanned (text-less) PDF gets a clear message and nothing is sent", async () => {
    const user = await newUser();
    const pdf = await makePdf();
    const { page, context } = await openUpload(user.token);
    try {
      let sent = false;
      page.on("request", (r) => r.url().endsWith("/api/ai/upload-resume") && (sent = true));
      await page.locator('input[type="file"]').setInputFiles({ name: "scan.pdf", mimeType: "application/pdf", buffer: pdf });
      await page.getByRole("button", { name: "Import resume" }).click();
      assert.match(await toast(page, "No text found"), /scanned image/);
      assert.equal(sent, false, "an empty resume text was sent to the API");
    } finally {
      await context.close();
    }
  });

  test("a non-PDF file is refused before upload", async () => {
    const user = await newUser();
    const { page, context } = await openUpload(user.token);
    try {
      await page.locator('input[type="file"]').setInputFiles({ name: "resume.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer: Buffer.from("PK fake docx") });
      assert.match(await toast(page, "PDF"), /Please choose a PDF file/);
      assert.ok(await page.getByRole("button", { name: "Import resume" }).isDisabled());
    } finally {
      await context.close();
    }
  });

  test("the PDF reader is not downloaded until it is needed", async () => {
    const user = await newUser();
    const { page, context } = await openPage(browser, { token: user.token });
    const scripts = [];
    page.on("request", (r) => r.resourceType() === "script" && scripts.push(r.url()));
    try {
      await page.goto(WEB + "/app");
      await page.getByRole("heading", { name: /Welcome back/ }).waitFor();
      await page.waitForLoadState("networkidle");
      assert.deepEqual(scripts.filter((u) => /pdfjs|pdftotext/i.test(u)), [], "pdf.js loaded on the workspace page");
    } finally {
      await context.close();
    }
  });
});

describe("AI pages without an AI key", () => {
  test("the Enhancer shows what to configure, mentioning both local and Vercel setups", async () => {
    const user = await newUser();
    const resume = await newResume(user.token, "For analysis", FULL_RESUME);
    const { page, context } = await openPage(browser, { token: user.token, path: `/app/enhance/${resume._id}` });
    try {
      await page.getByRole("button", { name: "Analyse my resume" }).click();
      await page.getByText("The analysis failed").waitFor();
      const panel = await page.locator("section", { hasText: "The analysis failed" }).innerText();
      assert.match(panel, /GROQ_API_KEY/);
      assert.match(panel, /Vercel/);
      assert.match(panel, /server\/\.env/);
    } catch (e) {
      await snap(page, "enhancer-no-key");
      throw e;
    } finally {
      await context.close();
    }
  });
});
