/**
 * E2E: the resume builder — every section, saving, design panel, unsaved-change
 * protection, PDF export and access control.
 */
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { launch, openPage, pdfPageCount, snap, toast, WEB } from "../helpers/browser.mjs";
import { call, FULL_RESUME, newResume, newUser } from "../helpers/api.mjs";

let browser;
before(async () => (browser = await launch()));
after(async () => browser?.close());

const section = (page, name) => page.locator(`button[title="${name}"]`).click();
const status = (page) => page.getByText(/All changes saved|Unsaved changes|Saving…/).first();
const saveWithShortcut = async (page) => {
  await page.keyboard.press("Control+s");
  await page.getByText("All changes saved").waitFor();
};
const fetchResume = async (token, id) => (await call("GET", `/api/resumes/get/${id}`, { token })).body.resume;

describe("builder — editing and saving", () => {
  test("create from the workspace, fill every section, save with Ctrl+S, reload and see everything persisted", async () => {
    const user = await newUser();
    const { page, context, errors } = await openPage(browser, { token: user.token, path: "/app" });
    try {
      // create
      await page.getByRole("button", { name: "New resume" }).first().click();
      await page.getByPlaceholder("e.g. Frontend Engineer — Acme").fill("Graduate Engineer — Acme");
      await page.getByRole("button", { name: "Create and open" }).click();
      await page.waitForURL(/\/app\/builder\//);
      const resumeId = page.url().split("/").pop();
      assert.equal(await page.getByLabel("Resume title").inputValue(), "Graduate Engineer — Acme");
      assert.match(await status(page).innerText(), /All changes saved/);

      // personal
      await page.getByPlaceholder("Full name").fill("Ishita Verma");
      await page.getByPlaceholder("Profession").fill("Backend Developer");
      await page.getByPlaceholder("Email address").fill("ishita@example.test");
      await page.getByPlaceholder("Phone number").fill("+91 90000 00000");
      await page.getByPlaceholder("Location").fill("Pune, India");
      await page.getByPlaceholder("LinkedIn").fill("linkedin.com/in/ishita");
      assert.match(await status(page).innerText(), /Unsaved changes/);
      assert.ok((await page.locator("#resume-preview").innerText()).includes("Ishita Verma"), "live preview updates");

      // summary
      await section(page, "Summary");
      await page.getByPlaceholder(/Write a compelling summary/).fill("Backend developer focused on reliable APIs.");

      // experience: two roles, current-job checkbox, remove the first
      await section(page, "Experience");
      await page.getByRole("button", { name: "Add role" }).click();
      await page.getByRole("button", { name: "Add role" }).click();
      const companies = page.getByPlaceholder("Company name");
      const titles = page.getByPlaceholder("Job title");
      await companies.nth(0).fill("Temp Co");
      await titles.nth(0).fill("Trainee");
      await companies.nth(1).fill("Initech");
      await titles.nth(1).fill("Backend Engineer");
      await page.getByLabel("Start").nth(1).fill("2024-02");
      await page.getByText("I currently work here").nth(1).click();
      assert.ok(await page.getByLabel("End").nth(1).isDisabled(), "end date disabled for current job");
      await page.getByPlaceholder(/Key responsibilities/).nth(1).fill("Built payment APIs.\nCut latency by 30%.");
      await page.getByRole("button", { name: "Remove Role" }).nth(0).click();
      assert.equal(await companies.count(), 1);
      assert.equal(await companies.nth(0).inputValue(), "Initech", "the right role was removed");

      // education
      await section(page, "Education");
      await page.getByRole("button", { name: "Add education" }).click();
      await page.getByPlaceholder("University or school").fill("Chitkara University");
      await page.getByPlaceholder("e.g. BSc, MA").fill("B.E.");
      await page.getByPlaceholder("e.g. Computer Science").fill("Computer Science");
      await page.getByLabel("Graduation").fill("2027-06");

      // projects
      await section(page, "Projects");
      await page.getByRole("button", { name: "Add project" }).click();
      await page.getByPlaceholder("Project name").fill("Queue Lab");
      await page.getByPlaceholder("https://…").fill("https://example.test/queue");
      await page.getByPlaceholder(/What it does/).fill("Distributed job queue.");

      // skills: comma list, case-insensitive de-duplication, Enter key, removal
      await section(page, "Skills");
      const skillInput = page.getByPlaceholder("e.g. TypeScript, Leadership, SQL");
      await skillInput.fill("Go, PostgreSQL");
      await page.getByRole("button", { name: "Add", exact: true }).click();
      await skillInput.fill("Docker");
      await skillInput.press("Enter");
      await skillInput.fill("docker");
      await skillInput.press("Enter");
      await page.getByRole("button", { name: "Remove PostgreSQL" }).click();

      // certification
      await section(page, "Certifications");
      await page.getByRole("button", { name: "Add certification" }).click();
      await page.getByPlaceholder("e.g. AWS Solutions Architect").fill("CKA");
      await page.getByPlaceholder("e.g. Amazon Web Services").fill("CNCF");
      await page.getByLabel("Issued").fill("2025-03");

      await saveWithShortcut(page);
      await page.reload();
      await page.getByLabel("Resume title").waitFor();

      const saved = await fetchResume(user.token, resumeId);
      assert.equal(saved.personal_info.full_name, "Ishita Verma");
      assert.equal(saved.professional_summary, "Backend developer focused on reliable APIs.");
      assert.equal(saved.experience.length, 1);
      assert.equal(saved.experience[0].company, "Initech");
      assert.equal(saved.experience[0].is_current, true);
      assert.equal(saved.education[0].graduation_date, "2027-06");
      assert.equal(saved.project[0].link, "https://example.test/queue");
      assert.deepEqual(saved.skills, ["Go", "Docker"], "duplicate (other case) ignored, removal persisted");
      assert.equal(saved.certification[0].certificate_name, "CKA");

      // certification month must survive the round trip (stored as a Date on the server)
      await section(page, "Certifications");
      assert.equal(await page.getByLabel("Issued").inputValue(), "2025-03", "issued month shown after reload");
      const previewText = await page.locator("#resume-preview").innerText();
      assert.ok(!/Invalid Date|T00:00:00/.test(previewText), `preview shows a clean certification date, got: ${previewText.match(/.*CKA.*\n?.*/)?.[0]}`);
      assert.match(previewText, /Mar 2025/, "certification date formatted as Mar 2025");

      assert.deepEqual(errors, [], "no console errors in the builder");
    } catch (e) {
      await snap(page, "builder-full-flow");
      throw e;
    } finally {
      await context.close();
    }
  });

  test("renaming the title inline is saved and shown in the workspace", async () => {
    const user = await newUser();
    const resume = await newResume(user.token, "Old title");
    const { page, context } = await openPage(browser, { token: user.token, path: `/app/builder/${resume._id}` });
    try {
      await page.getByLabel("Resume title").fill("New shiny title");
      await saveWithShortcut(page);
      await page.getByRole("link", { name: "Workspace" }).first().click();
      await page.getByRole("heading", { name: "New shiny title" }).waitFor();
    } finally {
      await context.close();
    }
  });

  test("clearing the title and saving does not leave a nameless resume", async () => {
    const user = await newUser();
    const resume = await newResume(user.token, "Keep me named");
    const { page, context } = await openPage(browser, { token: user.token, path: `/app/builder/${resume._id}` });
    try {
      await page.getByLabel("Resume title").fill("");
      await page.keyboard.press("Control+s");
      await page.waitForTimeout(1200);
      const saved = await fetchResume(user.token, resume._id);
      assert.ok(saved.title && saved.title.trim(), `title should never be saved empty (saved: ${JSON.stringify(saved.title)})`);
    } finally {
      await context.close();
    }
  });

  test("Save button is disabled when there is nothing to save", async () => {
    const user = await newUser();
    const resume = await newResume(user.token, "Clean");
    const { page, context } = await openPage(browser, { token: user.token, path: `/app/builder/${resume._id}` });
    try {
      const save = page.getByRole("button", { name: "Save", exact: true });
      await save.waitFor();
      assert.ok(await save.isDisabled());
      await page.getByPlaceholder("Full name").fill("x");
      assert.ok(await save.isEnabled());
    } finally {
      await context.close();
    }
  });

  test("leaving with unsaved changes asks for confirmation", async () => {
    const user = await newUser();
    const resume = await newResume(user.token, "Unsaved");
    const { page, context } = await openPage(browser, { token: user.token, path: `/app/builder/${resume._id}` });
    try {
      await page.getByPlaceholder("Full name").fill("Changed but not saved");
      await page.getByPlaceholder("Full name").click(); // user activation is required for beforeunload
      const dialog = new Promise((resolve) => page.once("dialog", (d) => resolve(d)));
      await page.close({ runBeforeUnload: true });
      const d = await Promise.race([dialog, new Promise((r) => setTimeout(() => r(null), 3000))]);
      assert.ok(d, "a beforeunload confirmation should appear");
      assert.equal(d.type(), "beforeunload");
      await d.dismiss().catch(() => {});
    } finally {
      await context.close();
    }
  });

  test("in-app navigation away with unsaved changes also warns (React Router links)", async () => {
    const user = await newUser();
    const resume = await newResume(user.token, "Unsaved nav");
    const { page, context } = await openPage(browser, { token: user.token, path: `/app/builder/${resume._id}` });
    try {
      await page.getByPlaceholder("Full name").fill("Will this be lost?");
      let prompted = false;
      page.on("dialog", async (d) => {
        prompted = true;
        await d.dismiss();
      });
      await page.getByRole("link", { name: "Workspace" }).first().click();
      await page.waitForTimeout(800);
      const leftBuilder = !page.url().includes("/builder/");
      assert.ok(prompted || !leftBuilder, "clicking an in-app link with unsaved edits should warn before discarding them");
    } finally {
      await context.close();
    }
  });

  test("AI Enhance on an experience entry is disabled until company and job title are filled", async () => {
    const user = await newUser();
    const resume = await newResume(user.token, "AI gate");
    const { page, context } = await openPage(browser, { token: user.token, path: `/app/builder/${resume._id}` });
    try {
      await section(page, "Experience");
      await page.getByRole("button", { name: "Add role" }).click();
      const aiButton = page.getByRole("button", { name: "AI Enhance" });
      assert.ok(await aiButton.isDisabled());
      await page.getByPlaceholder("Company name").fill("Acme");
      await page.getByPlaceholder("Job title").fill("Engineer");
      assert.ok(await aiButton.isEnabled());
    } finally {
      await context.close();
    }
  });
});

describe("builder — skills input", () => {
  test("a comma-separated list containing the same skill twice (different case) adds it once", async () => {
    const user = await newUser();
    const resume = await newResume(user.token, "Skills");
    const { page, context } = await openPage(browser, { token: user.token, path: `/app/builder/${resume._id}` });
    try {
      await section(page, "Skills");
      await page.getByPlaceholder("e.g. TypeScript, Leadership, SQL").fill("React, react, REACT , Node.js");
      await page.getByRole("button", { name: "Add", exact: true }).click();
      await saveWithShortcut(page);
      const saved = await fetchResume(user.token, resume._id);
      assert.deepEqual(saved.skills, ["React", "Node.js"]);
    } finally {
      await context.close();
    }
  });
});

describe("builder — design panel", () => {
  test("template, accent colour and font apply live and persist after saving", async () => {
    const user = await newUser();
    const resume = await newResume(user.token, "Design me", FULL_RESUME);
    const { page, context } = await openPage(browser, { token: user.token, path: `/app/builder/${resume._id}` });
    try {
      await page.getByRole("button", { name: "Design", exact: true }).click();
      const panel = page.getByRole("dialog", { name: "Design" });
      await panel.getByRole("button", { name: /^Executive/ }).click();
      await panel.getByRole("button", { name: /JetBrains Mono/ }).click();
      await panel.getByLabel("Hex colour").fill("#123456");
      const fontFamily = await page.locator("#resume-preview").evaluate((el) => el.style.fontFamily);
      assert.match(fontFamily, /JetBrains Mono/);
      await panel.getByRole("button", { name: "Done" }).click();
      await saveWithShortcut(page);
      const saved = await fetchResume(user.token, resume._id);
      assert.equal(saved.template, "modernProTemplate");
      assert.equal(saved.font_family, "jetbrains");
      assert.equal(saved.accent_color, "#123456");
    } catch (e) {
      await snap(page, "builder-design");
      throw e;
    } finally {
      await context.close();
    }
  });

  test("an invalid hex colour typed in the design panel is not saved to the resume", async () => {
    const user = await newUser();
    const resume = await newResume(user.token, "Bad colour", FULL_RESUME);
    const { page, context } = await openPage(browser, { token: user.token, path: `/app/builder/${resume._id}` });
    try {
      await page.getByRole("button", { name: "Design", exact: true }).click();
      await page.getByLabel("Hex colour").fill("zzz");
      await page.getByRole("button", { name: "Done" }).click();
      await page.keyboard.press("Control+s");
      await page.waitForTimeout(1200);
      const saved = await fetchResume(user.token, resume._id);
      assert.match(saved.accent_color, /^#[0-9a-f]{6}$/i, `accent colour should stay a valid hex (saved ${saved.accent_color})`);
    } finally {
      await context.close();
    }
  });

  test("Escape closes the design panel", async () => {
    const user = await newUser();
    const resume = await newResume(user.token, "Esc");
    const { page, context } = await openPage(browser, { token: user.token, path: `/app/builder/${resume._id}` });
    try {
      await page.getByRole("button", { name: "Design", exact: true }).click();
      await page.getByRole("dialog", { name: "Design" }).waitFor();
      await page.keyboard.press("Escape");
      await page.getByRole("dialog", { name: "Design" }).waitFor({ state: "detached" });
    } finally {
      await context.close();
    }
  });
});

describe("builder — PDF export", () => {
  test("printing a one-page resume produces exactly one page containing only the resume", async () => {
    const user = await newUser();
    const resume = await newResume(user.token, "Print me", FULL_RESUME);
    const { page, context } = await openPage(browser, { token: user.token, path: `/app/builder/${resume._id}` });
    try {
      await page.locator("#resume-preview").waitFor();
      // A long editor column (3 roles open) makes the page much taller than one sheet.
      await section(page, "Experience");
      await page.getByRole("button", { name: "Add role" }).click();
      await page.waitForTimeout(300);
      await page.emulateMedia({ media: "print" });
      const pdf = await page.pdf({ format: "Letter", printBackground: true });
      const pages = pdfPageCount(pdf);
      assert.equal(pages, 1, `expected a 1-page PDF, got ${pages} (blank trailing pages?)`);
    } finally {
      await context.close();
    }
  });
});

describe("builder — access control", () => {
  test("opening a resume that does not exist returns to the workspace", async () => {
    const user = await newUser();
    const { page, context } = await openPage(browser, { token: user.token, path: "/app/builder/64b7f0c2a1b2c3d4e5f60718" });
    try {
      await page.waitForURL(WEB + "/app");
      await toast(page, "not found");
    } finally {
      await context.close();
    }
  });

  test("another user's resume cannot be opened in the builder", async () => {
    const owner = await newUser();
    const intruder = await newUser();
    const resume = await newResume(owner.token, "Private stuff", FULL_RESUME);
    const { page, context } = await openPage(browser, { token: intruder.token, path: `/app/builder/${resume._id}` });
    try {
      await page.waitForURL(WEB + "/app");
      assert.ok(!(await page.content()).includes("Priya Sharma"), "owner's data never rendered");
    } finally {
      await context.close();
    }
  });
});
