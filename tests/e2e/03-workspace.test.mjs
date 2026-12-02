/**
 * E2E: the workspace (folders, drag & drop, menus, search/sort/views), public
 * sharing, link safety on public resumes, unknown URLs and mobile layout.
 */
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { launch, openPage, snap, toast, WEB } from "../helpers/browser.mjs";
import { call, FULL_RESUME, newFolder, newResume, newUser } from "../helpers/api.mjs";

let browser;
before(async () => (browser = await launch()));
after(async () => browser?.close());

const sidebarCount = async (page, label) => {
  const row = page.locator("aside").getByRole("button", { name: label, exact: true }).locator("..");
  return Number((await row.locator("span.tabular-nums").innerText()).trim());
};
const listResumes = async (token) => (await call("GET", "/api/users/resumes", { token })).body.resumes;

/** A user with 3 resumes: two in "Applications", one unfiled. */
const seedWorkspace = async () => {
  const user = await newUser();
  const folder = await newFolder(user.token, "Applications");
  const a = await newResume(user.token, "Alpha Resume", { ...FULL_RESUME, folderId: folder._id });
  const b = await newResume(user.token, "Bravo Resume", { ...FULL_RESUME, folderId: folder._id, personal_info: { ...FULL_RESUME.personal_info, profession: "Data Scientist" } });
  const c = await newResume(user.token, "Charlie Resume", FULL_RESUME);
  return { user, folder, resumes: [a, b, c] };
};

describe("workspace", () => {
  test("sidebar counts and folder filtering are correct", async () => {
    const { user } = await seedWorkspace();
    const { page, context, errors } = await openPage(browser, { token: user.token, path: "/app" });
    try {
      await page.getByRole("heading", { name: "Alpha Resume" }).waitFor();
      assert.equal(await sidebarCount(page, "All resumes"), 3);
      assert.equal(await sidebarCount(page, "Unfiled"), 1);
      assert.equal(await sidebarCount(page, "Applications"), 2);
      // The selected folder is kept in the URL, so the list updates a tick after the click.
      const articleCount = (n) => page.waitForFunction((count) => document.querySelectorAll("article").length === count, n);
      await page.locator("aside").getByRole("button", { name: "Applications", exact: true }).click();
      await articleCount(2);
      assert.match(page.url(), /[?&]folder=/, "the selected folder is kept in the URL");
      await page.locator("aside").getByRole("button", { name: "Unfiled", exact: true }).click();
      await articleCount(1);
      await page.getByRole("heading", { name: "Charlie Resume" }).waitFor();
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });

  test("create, rename and delete a folder through the UI (resumes survive deletion)", async () => {
    const { user } = await seedWorkspace();
    const { page, context } = await openPage(browser, { token: user.token, path: "/app" });
    try {
      await page.getByRole("button", { name: "New folder" }).click();
      await page.getByPlaceholder("e.g. Summer internships").fill("Internships 2026");
      await page.getByRole("button", { name: "Create folder" }).click();
      await page.locator("aside").getByRole("button", { name: "Internships 2026", exact: true }).waitFor();

      // rename existing "Applications"
      const row = page.locator("aside").getByRole("button", { name: "Applications", exact: true }).locator("..");
      await row.hover();
      await row.getByRole("button", { name: "Rename folder" }).click();
      await page.getByPlaceholder("e.g. Summer internships").fill("Job Applications");
      await page.getByRole("button", { name: "Save folder" }).click();
      await page.locator("aside").getByRole("button", { name: "Job Applications", exact: true }).waitFor();

      // delete it — its 2 resumes move to Unfiled
      const renamed = page.locator("aside").getByRole("button", { name: "Job Applications", exact: true }).locator("..");
      await renamed.hover();
      await renamed.getByRole("button", { name: "Delete folder" }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Delete folder" }).click();
      await page.locator("aside").getByRole("button", { name: "Job Applications", exact: true }).waitFor({ state: "detached" });
      assert.equal(await sidebarCount(page, "Unfiled"), 3);
      assert.equal((await listResumes(user.token)).length, 3, "no resume deleted with the folder");
    } catch (e) {
      await snap(page, "workspace-folders");
      throw e;
    } finally {
      await context.close();
    }
  });

  test("drag a resume card onto a folder to file it", async () => {
    const { user, folder, resumes } = await seedWorkspace();
    const { page, context } = await openPage(browser, { token: user.token, path: "/app" });
    try {
      const card = page.locator("article").filter({ hasText: "Charlie Resume" });
      const target = page.locator("aside").getByRole("button", { name: "Applications", exact: true }).locator("..");
      await card.dragTo(target);
      await toast(page, "Filed in Applications");
      assert.equal(await sidebarCount(page, "Applications"), 3);
      const saved = (await listResumes(user.token)).find((r) => r._id === resumes[2]._id);
      assert.equal(saved.folderId, folder._id);
    } catch (e) {
      await snap(page, "workspace-drag");
      throw e;
    } finally {
      await context.close();
    }
  });

  test("menu actions: duplicate, rename, move and delete (list view)", async () => {
    const { user } = await seedWorkspace();
    const { page, context } = await openPage(browser, { token: user.token, path: "/app" });
    try {
      await page.getByRole("button", { name: "list view" }).click();
      const menuFor = async (title) => {
        await page.locator("tr").filter({ hasText: title }).getByRole("button", { name: "More actions" }).click();
      };

      await menuFor("Charlie Resume");
      await page.getByRole("menuitem", { name: "Duplicate", exact: true }).click();
      await page.locator("tr").filter({ hasText: "Charlie Resume (copy)" }).waitFor();

      await menuFor("Charlie Resume (copy)");
      await page.getByRole("menuitem", { name: "Rename", exact: true }).click();
      await page.getByRole("dialog").getByRole("textbox").fill("Charlie — tailored");
      await page.getByRole("button", { name: "Save title" }).click();
      await page.locator("tr").filter({ hasText: "Charlie — tailored" }).waitFor();

      await menuFor("Charlie — tailored");
      await page.getByRole("menuitem", { name: "Move to folder", exact: true }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Applications" }).click();
      await toast(page, "Filed in Applications");

      await menuFor("Alpha Resume");
      await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
      await page.locator("tr").filter({ hasText: "Alpha Resume" }).waitFor({ state: "detached" });

      const titles = (await listResumes(user.token)).map((r) => r.title).sort();
      assert.deepEqual(titles, ["Bravo Resume", "Charlie Resume", "Charlie — tailored"]);
      assert.equal(await sidebarCount(page, "Applications"), 2);
    } catch (e) {
      await snap(page, "workspace-menu");
      throw e;
    } finally {
      await context.close();
    }
  });

  test("search matches titles and professions; empty state for no matches", async () => {
    const { user } = await seedWorkspace();
    const { page, context } = await openPage(browser, { token: user.token, path: "/app" });
    try {
      const search = page.getByPlaceholder("Search resumes…");
      await search.fill("bravo");
      assert.equal(await page.locator("article").count(), 1);
      await search.fill("data scientist");
      assert.equal(await page.locator("article").count(), 1, "profession search");
      await search.fill("zzz-nothing");
      await page.getByText("Nothing matches your search").waitFor();
    } finally {
      await context.close();
    }
  });

  test("sort A–Z orders titles case-insensitively; the view choice survives a reload", async () => {
    const user = await newUser();
    for (const t of ["delta", "Bravo", "alpha", "Charlie"]) await newResume(user.token, t);
    const { page, context } = await openPage(browser, { token: user.token, path: "/app" });
    try {
      await page.getByRole("combobox", { name: "Sort" }).selectOption("title");
      const titles = await page.locator("article h3").allInnerTexts();
      assert.deepEqual(titles, ["alpha", "Bravo", "Charlie", "delta"]);
      await page.getByRole("button", { name: "list view" }).click();
      await page.reload();
      await page.locator("table").waitFor();
    } finally {
      await context.close();
    }
  });

  test("folders in the sidebar are listed alphabetically regardless of case", async () => {
    const user = await newUser();
    for (const n of ["beta", "Alpha", "gamma", "Delta"]) await newFolder(user.token, n);
    const { page, context } = await openPage(browser, { token: user.token, path: "/app" });
    try {
      await page.locator("aside").getByRole("button", { name: "gamma", exact: true }).waitFor();
      const names = await page.locator("aside").getByRole("button").allInnerTexts();
      const folderNames = names.map((n) => n.trim()).filter((n) => ["beta", "Alpha", "gamma", "Delta"].includes(n));
      assert.deepEqual(folderNames, ["Alpha", "beta", "Delta", "gamma"]);
    } finally {
      await context.close();
    }
  });
});

describe("public sharing", () => {
  test("public link works signed-out; making it private again hides it", async () => {
    const user = await newUser();
    const resume = await newResume(user.token, "Shareable", FULL_RESUME);
    const { page, context } = await openPage(browser, { token: user.token, path: `/app/builder/${resume._id}` });
    const visitor = await openPage(browser);
    try {
      await page.getByRole("button", { name: "Private" }).click();
      await toast(page, "now public");
      await visitor.page.goto(`${WEB}/view/${resume._id}`);
      await visitor.page.getByText("Priya Sharma").first().waitFor();

      await page.getByRole("button", { name: "Public", exact: true }).click();
      await toast(page, "now private");
      await visitor.page.reload();
      await visitor.page.getByRole("heading", { name: "Resume not found" }).waitFor();
    } finally {
      await context.close();
      await visitor.context.close();
    }
  });

  test("malicious javascript: links in a public resume cannot run script", async () => {
    const user = await newUser();
    const payload = "javascript:document.title='XSS-'+document.domain";
    const resume = await newResume(user.token, "Booby-trapped", {
      ...FULL_RESUME,
      public: true,
      template: "classic",
      project: [{ name: "Click me", type: "x", description: "y", link: payload }],
      certification: [{ certificate_name: "Cert", issuer: "i", issue_date: "2025-01", credential_url: payload, description: "" }],
    });
    const visitor = await openPage(browser, { path: `/view/${resume._id}` });
    try {
      await visitor.page.getByText("Click me").first().waitFor();
      // React 19 rewrites javascript: hrefs into a harmless "blocked" URL, so only
      // hrefs that still carry the attacker's payload count as exploitable.
      const hrefs = await visitor.page.locator('a[href^="javascript:" i]').evaluateAll((as) => as.map((a) => a.getAttribute("href")));
      const withPayload = hrefs.filter((h) => h.includes("document.title"));
      const link = visitor.page.locator("a").filter({ hasText: "Click me" }).first();
      if (await link.count()) await link.click({ noWaitAfter: true }).catch(() => {});
      await visitor.page.waitForTimeout(500);
      const title = await visitor.page.title();
      if (hrefs.length) test.diagnostic?.(`javascript: hrefs neutralised by React: ${hrefs.length}`);
      assert.ok(!title.startsWith("XSS-"), `script executed from a resume link (document.title became "${title}")`);
      assert.deepEqual(withPayload, [], "attacker payload present in rendered links");
    } finally {
      await visitor.context.close();
    }
  });
});

describe("routing and layout", () => {
  test("an unknown URL shows a not-found page instead of a blank screen", async () => {
    const { page, context } = await openPage(browser, { path: "/this-page-does-not-exist" });
    try {
      await page.waitForTimeout(800);
      const text = (await page.locator("#root").innerText()).trim();
      assert.ok(text.length > 0, "page is completely blank");
      assert.match(text, /not found|404/i);
    } finally {
      await context.close();
    }
  });

  test("key pages have no horizontal scrolling on a 390px phone screen", async () => {
    const { user, resumes } = await seedWorkspace();
    const overflow = {};
    for (const [name, path, token] of [
      ["landing", "/", null],
      ["log-in", "/login", null],
      ["sign-up", "/signup", null],
      ["workspace", "/app", user.token],
      ["builder", `/app/builder/${resumes[0]._id}`, user.token],
    ]) {
      const { page, context } = await openPage(browser, { token, path, viewport: { width: 390, height: 844 } });
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(500);
      const { sw, cw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
      if (sw > cw + 1) {
        overflow[name] = `${sw}px wide in a ${cw}px viewport`;
        await snap(page, `mobile-overflow-${name}`);
      }
      await context.close();
    }
    assert.deepEqual(overflow, {}, "pages overflow horizontally on mobile");
  });
});
