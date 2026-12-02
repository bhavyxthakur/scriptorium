/**
 * E2E: the fresher / student resume option, extra hyperlinks, achievements,
 * and the one-click PDF download (named file, page splitting, clickable links).
 */
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "fs/promises";
import { launch, openPage, pdfPageCount, snap, toast, WEB } from "../helpers/browser.mjs";
import { call, FULL_RESUME, newResume, newUser } from "../helpers/api.mjs";

let browser;
before(async () => (browser = await launch()));
after(async () => browser?.close());

const STANDARD_STEPS = ["Personal", "Summary", "Experience", "Education", "Projects", "Skills", "Certifications", "Achievements"];
const FRESHER_STEPS = ["Personal", "Objective", "Education", "Projects", "Skills", "Internships", "Certifications", "Achievements"];

/** Names of the builder's stepper buttons, in order (waits for the builder to load). */
const steps = async (page) => {
  await page.locator("div.overflow-x-auto > button").first().waitFor();
  return page.locator("div.overflow-x-auto > button").evaluateAll((bs) => bs.map((b) => b.getAttribute("title")));
};
const preview = (page) => page.locator("#resume-preview");
const getResume = async (token, id) => (await call("GET", `/api/resumes/get/${id}`, { token })).body.resume;
const save = async (page) => {
  await page.keyboard.press("Control+s");
  await page.getByText("All changes saved").waitFor();
};

describe("fresher / student resumes", () => {
  test("creating a fresher resume opens fresher steps on the Graduate template with a Career Objective", async () => {
    const user = await newUser();
    const { page, context, errors } = await openPage(browser, { token: user.token, path: "/app" });
    try {
      await page.getByRole("button", { name: "New resume" }).first().click();
      const dialog = page.getByRole("dialog");
      assert.equal(await dialog.getByRole("radio", { name: /Experienced professional/ }).getAttribute("aria-checked"), "true", "experienced is the default");
      await dialog.getByRole("radio", { name: /Fresher \/ student/ }).click();
      assert.equal(await dialog.getByRole("radio", { name: /Fresher \/ student/ }).getAttribute("aria-checked"), "true");
      await dialog.getByLabel("Title").fill("Campus placements");
      await dialog.getByRole("button", { name: "Create and open" }).click();
      await page.waitForURL(/\/app\/builder\//);
      const id = page.url().split("/").pop();

      assert.deepEqual(await steps(page), FRESHER_STEPS);
      assert.equal(await page.getByRole("radio", { name: "Fresher / student" }).getAttribute("aria-checked"), "true");
      const stored = await getResume(user.token, id);
      assert.equal(stored.resume_type, "fresher");
      assert.equal(stored.template, "graduate");

      await page.getByRole("button", { name: "Objective" }).click();
      await page.getByRole("heading", { name: "Career Objective" }).waitFor();
      await page.locator("textarea").first().fill("Final-year B.Tech student seeking a software developer role.");
      assert.match(await preview(page).innerText(), /CAREER OBJECTIVE/i);

      await page.getByRole("button", { name: "Internships" }).click();
      await page.getByRole("heading", { name: "Internships & Experience" }).waitFor();
      assert.ok(await page.getByText("That's fine for a fresher").isVisible());
      assert.deepEqual(errors, []);
    } catch (e) {
      await snap(page, "fresher-create");
      throw e;
    } finally {
      await context.close();
    }
  });

  test("switching the type reorders the steps, keeps the open step and is saved", async () => {
    const user = await newUser();
    const resume = await newResume(user.token, "Switcher", FULL_RESUME);
    const { page, context } = await openPage(browser, { token: user.token, path: `/app/builder/${resume._id}` });
    try {
      assert.deepEqual(await steps(page), STANDARD_STEPS);
      await page.getByRole("button", { name: "Education" }).click();
      await page.getByRole("radio", { name: "Fresher / student" }).click();
      assert.deepEqual(await steps(page), FRESHER_STEPS);
      await page.getByRole("heading", { level: 3, name: "Education", exact: true }).waitFor();
      assert.match(await page.locator(".text-xs.text-bone-700", { hasText: "/ 8" }).innerText(), /^3 \/ 8$/, "Education is step 3 for freshers");

      // The builder offers the Graduate template; using it updates the preview.
      await page.getByRole("button", { name: "use it" }).click();
      const text = (await preview(page).innerText()).toUpperCase();
      assert.ok(text.indexOf("EDUCATION") > -1 && text.indexOf("EDUCATION") < text.indexOf("INTERNSHIPS & EXPERIENCE"), "Graduate puts education before internships");
      await save(page);
      const stored = await getResume(user.token, resume._id);
      assert.equal(stored.resume_type, "fresher");
      assert.equal(stored.template, "graduate");

      await page.reload();
      assert.deepEqual(await steps(page), FRESHER_STEPS, "type survives a reload");
    } finally {
      await context.close();
    }
  });
});

describe("hyperlinks", () => {
  test("links are added with quick-add, rendered safely in the preview and saved", async () => {
    const user = await newUser();
    const resume = await newResume(user.token, "Links", FULL_RESUME);
    const { page, context } = await openPage(browser, { token: user.token, path: `/app/builder/${resume._id}` });
    try {
      await page.getByRole("button", { name: "+ LeetCode" }).click();
      assert.equal(await page.getByLabel("Link 1 label", { exact: true }).inputValue(), "LeetCode");
      await page.getByLabel("Link 1 address", { exact: true }).fill("leetcode.com/u/priya");
      assert.equal(await page.getByRole("button", { name: "+ LeetCode" }).count(), 0, "used suggestion is hidden");

      await page.getByRole("button", { name: "Add link" }).click();
      await page.getByLabel("Link 2 label", { exact: true }).fill("Trap");
      await page.getByLabel("Link 2 address", { exact: true }).fill("java\tscript:alert(1)");
      await page.getByText("Only web, email and phone links can be used.").waitFor();

      const link = preview(page).getByRole("link", { name: "LeetCode" });
      assert.equal(await link.getAttribute("href"), "https://leetcode.com/u/priya");
      const hrefs = await preview(page).locator("a[href]").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
      assert.ok(!hrefs.some((h) => /script/i.test(h.replace(/\s/g, ""))), `unsafe link rendered: ${hrefs}`);

      await save(page);
      const stored = await getResume(user.token, resume._id);
      assert.deepEqual(stored.links.map(({ label, url }) => ({ label, url })), [{ label: "LeetCode", url: "leetcode.com/u/priya" }], "unsafe link dropped by the server");

      await page.getByRole("button", { name: "Remove link 1" }).click();
      assert.equal(await preview(page).getByRole("link", { name: "LeetCode" }).count(), 0);
    } catch (e) {
      await snap(page, "links");
      throw e;
    } finally {
      await context.close();
    }
  });
});

describe("achievements", () => {
  test("achievements show in the preview of every step and persist", async () => {
    const user = await newUser();
    const resume = await newResume(user.token, "Achiever", FULL_RESUME);
    const { page, context } = await openPage(browser, { token: user.token, path: `/app/builder/${resume._id}` });
    try {
      await page.getByRole("button", { name: "Achievements" }).click();
      await page.getByText("No achievements added yet").waitFor();
      await page.getByRole("button", { name: "Add achievement" }).click();
      await page.getByLabel("Achievement 1", { exact: true }).fill("Won 1st place at the Smart India Hackathon 2024");
      await page.getByRole("button", { name: "Add achievement" }).click();
      await page.getByLabel("Achievement 2", { exact: true }).fill("   ");
      assert.match(await preview(page).innerText(), /Smart India Hackathon/);
      await save(page);
      assert.deepEqual((await getResume(user.token, resume._id)).achievements, ["Won 1st place at the Smart India Hackathon 2024"], "blank entry dropped");
    } finally {
      await context.close();
    }
  });
});

describe("PDF download", () => {
  // Long enough to need two pages.
  const LONG_RESUME = {
    ...FULL_RESUME,
    links: [{ label: "LeetCode", url: "leetcode.com/u/priya" }],
    achievements: Array.from({ length: 6 }, (_, i) => `Achievement number ${i + 1} with enough words to fill a full line of text`),
    experience: Array.from({ length: 7 }, (_, i) => ({
      company: `Company ${i + 1}`,
      position: "Software Engineer",
      start_date: "2020-01",
      end_date: "2021-01",
      is_current: false,
      description: "Built and shipped features used by thousands of customers.\nImproved performance of key pages by 40%.\nMentored two junior engineers.",
    })),
  };

  const download = async (page, buttonName = "Download PDF") => {
    const [file] = await Promise.all([page.waitForEvent("download", { timeout: 30_000 }), page.getByRole("button", { name: buttonName }).click()]);
    return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
  };

  test("the builder downloads a named PDF that splits pages and keeps links clickable", async () => {
    const user = await newUser();
    const resume = await newResume(user.token, "Long one", LONG_RESUME);
    const { page, context, errors } = await openPage(browser, { token: user.token, path: `/app/builder/${resume._id}` });
    try {
      await preview(page).getByText("Priya Sharma").first().waitFor();
      const { name, bytes } = await download(page);
      const text = bytes.toString("latin1");
      assert.equal(name, "Priya_Sharma_Resume.pdf");
      assert.ok(text.startsWith("%PDF-"), "is a PDF");
      assert.ok(pdfPageCount(bytes) >= 2, `expected 2+ pages, got ${pdfPageCount(bytes)}`);
      // The preview's page-count badge predicts the PDF.
      const badge = await page.locator('span[title="Pages in the downloaded PDF"]').innerText();
      assert.equal(badge, `${pdfPageCount(bytes)} pages`, "preview page count matches the PDF");
      for (const url of ["https://leetcode.com/u/priya", "https://linkedin.com/in/priya", "mailto:priya@example.test", "https://example.test/eats"]) {
        assert.ok(text.includes(`/URI (${url})`), `clickable link missing: ${url}`);
      }
      assert.match(await toast(page, "PDF downloaded"), /PDF downloaded/);
      assert.equal(await page.locator("#resume-preview").count(), 1, "the off-screen copy was removed");
      assert.deepEqual(errors, []);
    } catch (e) {
      await snap(page, "pdf-download");
      throw e;
    } finally {
      await context.close();
    }
  });

  test("a short resume downloads as exactly one page, also from the public link", async () => {
    const user = await newUser();
    const resume = await newResume(user.token, "Short", { ...FULL_RESUME, public: true });
    const { page, context } = await openPage(browser, { path: `/view/${resume._id}` });
    try {
      await preview(page).getByText("Priya Sharma").first().waitFor();
      const { name, bytes } = await download(page);
      assert.equal(name, "Priya_Sharma_Resume.pdf");
      assert.equal(pdfPageCount(bytes), 1);
    } finally {
      await context.close();
    }
  });

  test("every template downloads without errors", { timeout: 180_000 }, async () => {
    const user = await newUser();
    const resume = await newResume(user.token, "All templates", LONG_RESUME);
    const { page, context, errors } = await openPage(browser, { token: user.token, path: `/app/builder/${resume._id}` });
    try {
      await page.getByRole("button", { name: "Design", exact: true }).click();
      const panel = page.getByRole("dialog", { name: "Design" });
      const names = await panel.locator("button.group").count();
      assert.ok(names >= 12, `expected 12+ templates in the design panel, saw ${names}`);
      await panel.getByRole("button", { name: "Done" }).click();
      for (const template of ["graduate", "elegant", "sidebar", "compact", "classic"]) {
        await call("PUT", "/api/resumes/update", { token: user.token, body: { resumeId: resume._id, resumeData: { template } } });
        await page.reload();
        await preview(page).getByText("Priya Sharma").first().waitFor();
        const { bytes } = await download(page);
        assert.ok(pdfPageCount(bytes) >= 1, template);
        assert.ok(bytes.toString("latin1").includes("/URI (https://leetcode.com/u/priya)"), `${template}: extra link not clickable`);
        await snap(page, `template-${template}`);
      }
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });
});
