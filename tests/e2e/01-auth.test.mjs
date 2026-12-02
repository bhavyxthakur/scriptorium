/**
 * E2E: landing page (animated hero, navigation, mobile menu), the Log in /
 * Sign up pages, and session handling.
 */
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { launch, openPage, snap, toast, WEB } from "../helpers/browser.mjs";
import { newUser, uid } from "../helpers/api.mjs";

let browser;
before(async () => (browser = await launch()));
after(async () => browser?.close());

/** The word currently shown at the end of the hero headline. */
const heroWord = (page) =>
  page.locator("h1 span.absolute").evaluateAll((spans) => spans.filter((s) => Number(getComputedStyle(s).opacity) > 0.9).map((s) => s.textContent));

const submit = (page) => page.locator('form button[type="submit"]');

describe("landing page", () => {
  test("hero headline, the four feature cards and no console errors", async () => {
    const { page, errors, context } = await openPage(browser, { path: "/" });
    try {
      await page.getByRole("heading", { level: 1, name: "Build a resume that gets you hired" }).waitFor();
      for (const title of ["Resume Builder", "AI Resume Enhancer", "Custom Templates", "Organised Workspace"]) {
        assert.ok(await page.getByRole("heading", { name: title }).isVisible(), `feature card "${title}" visible`);
      }
      assert.ok(await page.getByRole("heading", { name: /three steps/ }).isVisible(), "How it works section");
      assert.deepEqual(errors, [], "no console errors on landing");
    } finally {
      await context.close();
    }
  });

  test('account actions say "Log in" and "Sign up" everywhere — no "Get started" or "Sign in"', async () => {
    const { page, context } = await openPage(browser, { path: "/" });
    try {
      await page.getByRole("heading", { level: 1 }).waitFor();
      const body = await page.locator("body").innerText();
      assert.doesNotMatch(body, /Get started|Sign in\b/i);
      const header = page.locator("header");
      assert.ok(await header.getByRole("link", { name: "Log in", exact: true }).isVisible());
      assert.ok(await header.getByRole("link", { name: "Sign up", exact: true }).isVisible());
    } finally {
      await context.close();
    }
  });

  test("hero Sign up opens /signup and hero Log in opens /login", async () => {
    const { page, context } = await openPage(browser, { path: "/" });
    try {
      const hero = page.locator("main section").first();
      await hero.getByRole("link", { name: "Sign up", exact: true }).click();
      await page.waitForURL(WEB + "/signup");
      await page.getByRole("heading", { name: "Create your account" }).waitFor();
      await page.goBack();
      await page.locator("main section").first().getByRole("link", { name: "Log in", exact: true }).click();
      await page.waitForURL(WEB + "/login");
      await page.getByRole("heading", { name: "Log in to your account" }).waitFor();
    } finally {
      await context.close();
    }
  });

  test("the last headline word rotates over time", async () => {
    const { page, context } = await openPage(browser, { path: "/" });
    try {
      await page.getByRole("heading", { level: 1 }).waitFor();
      await page.waitForTimeout(1200);
      const first = await heroWord(page);
      assert.deepEqual(first, ["hired"]);
      const seen = new Set(first);
      for (let i = 0; i < 6 && seen.size < 3; i++) {
        await page.waitForTimeout(1000);
        (await heroWord(page)).forEach((w) => seen.add(w));
      }
      assert.ok(seen.size >= 3, `expected the word to change, saw ${[...seen]}`);
    } finally {
      await context.close();
    }
  });

  test("with reduced motion the headline stays still", async () => {
    const { page, context } = await openPage(browser, { path: "/", contextOptions: { reducedMotion: "reduce" } });
    try {
      await page.getByRole("heading", { level: 1 }).waitFor();
      for (let i = 0; i < 4; i++) {
        await page.waitForTimeout(1000);
        assert.deepEqual(await heroWord(page), ["hired"], `changed after ${i + 1}s`);
      }
    } finally {
      await context.close();
    }
  });

  test("every in-page link scrolls to a section that exists", async () => {
    const { page, context } = await openPage(browser, { path: "/" });
    try {
      await page.getByRole("heading", { level: 1 }).waitFor();
      const anchors = await page.locator('a[href^="#"]').evaluateAll((as) => [...new Set(as.map((a) => a.getAttribute("href")))]);
      assert.ok(anchors.length >= 5, `only ${anchors.length} anchors`);
      for (const href of anchors) assert.equal(await page.locator(href).count(), 1, `${href} section exists`);
      await page.locator("header").getByRole("link", { name: "How it works" }).click();
      await page.waitForTimeout(800);
      const top = await page.locator("#how-it-works").evaluate((el) => el.getBoundingClientRect().top);
      assert.ok(top >= 0 && top < 200, `section not scrolled into view (top ${top})`);
    } finally {
      await context.close();
    }
  });

  test("mobile menu: opens, offers Log in and Sign up, closes with Escape and unlocks scrolling", async () => {
    const { page, context } = await openPage(browser, { path: "/", viewport: { width: 375, height: 760 } });
    try {
      await page.getByRole("button", { name: "Open menu" }).click();
      const menu = page.getByRole("dialog", { name: "Menu" });
      await menu.waitFor();
      assert.ok(await menu.getByRole("link", { name: "Sign up" }).isVisible());
      assert.ok(await menu.getByRole("link", { name: "Log in" }).isVisible());
      assert.equal(await page.evaluate(() => document.body.style.overflow), "hidden");
      await page.keyboard.press("Escape");
      await menu.waitFor({ state: "detached" });
      assert.equal(await page.evaluate(() => document.body.style.overflow), "");
      await page.getByRole("button", { name: "Open menu" }).click();
      await page.getByRole("dialog", { name: "Menu" }).getByRole("link", { name: "Sign up" }).click();
      await page.waitForURL(WEB + "/signup");
    } finally {
      await context.close();
    }
  });
});

describe("log in / sign up pages", () => {
  test("the switcher changes the form and the address, keeping what was typed", async () => {
    const { page, context } = await openPage(browser, { path: "/login" });
    try {
      const tabs = page.getByRole("tab");
      assert.equal(await page.getByRole("tab", { name: "Log in" }).getAttribute("aria-selected"), "true");
      await page.getByLabel("Email").fill("kept@example.test");
      await page.getByRole("tab", { name: "Sign up" }).click();
      await page.waitForURL(WEB + "/signup");
      await page.getByRole("heading", { name: "Create your account" }).waitFor();
      assert.equal(await page.getByRole("tab", { name: "Sign up" }).getAttribute("aria-selected"), "true");
      assert.equal(await page.getByLabel("Email").inputValue(), "kept@example.test");
      assert.ok(await page.getByLabel("Full name").isVisible(), "name is asked for on sign up");
      assert.equal(await tabs.count(), 2);
      await page.getByRole("button", { name: "Log in", exact: true }).last().click(); // "Already have an account? Log in"
      await page.waitForURL(WEB + "/login");
      assert.equal(await page.getByLabel("Full name").count(), 0);
    } finally {
      await context.close();
    }
  });

  test("Back to home returns to the landing page", async () => {
    const { page, context } = await openPage(browser, { path: "/signup" });
    try {
      await page.getByRole("link", { name: "Back to home" }).click();
      await page.waitForURL(WEB + "/");
      await page.getByRole("heading", { level: 1 }).waitFor();
    } finally {
      await context.close();
    }
  });

  test("sign up at /signup lands in the workspace with the user's name", async () => {
    const { page, context, errors } = await openPage(browser, { path: "/signup" });
    const email = `ui.${uid()}@example.test`;
    try {
      await page.getByLabel("Full name").fill("Aarav Mehta");
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password", { exact: true }).fill("Secret123");
      await submit(page).click();
      await page.waitForURL(WEB + "/app");
      await page.getByRole("heading", { name: /Welcome back, Aarav/ }).waitFor();
      assert.ok(await page.evaluate(() => localStorage.getItem("token")), "token stored");
      assert.deepEqual(errors, []);
    } catch (e) {
      await snap(page, "auth-register");
      throw e;
    } finally {
      await context.close();
    }
  });

  test("signing up with an existing email (different case) switches to Log in with the email kept", async () => {
    const existing = await newUser();
    const { page, context } = await openPage(browser, { path: "/signup" });
    try {
      await page.getByLabel("Full name").fill("Someone");
      await page.getByLabel("Email").fill(existing.email.toUpperCase());
      await page.getByLabel("Password", { exact: true }).fill("Another123");
      await submit(page).click();
      assert.match(await toast(page, "already exists"), /already exists.*log in/i);
      await page.getByRole("heading", { name: "Log in to your account" }).waitFor();
      await page.waitForURL(WEB + "/login");
      assert.equal(await page.getByLabel("Email").inputValue(), existing.email.toUpperCase());
      assert.equal(await page.getByLabel("Password", { exact: true }).inputValue(), "", "password cleared");
    } finally {
      await context.close();
    }
  });

  test("log in works with any email case and spaces, and pressing Enter submits", async () => {
    const user = await newUser();
    const { page, context } = await openPage(browser, { path: "/login" });
    try {
      await page.getByLabel("Email").fill(`  ${user.email.toUpperCase()}  `);
      await page.getByLabel("Password", { exact: true }).fill(user.password);
      await page.getByLabel("Password", { exact: true }).press("Enter");
      await page.waitForURL(WEB + "/app");
      await page.getByRole("heading", { name: /Welcome back/ }).waitFor();
    } finally {
      await context.close();
    }
  });

  test("a signed-in visitor opening /login or /signup goes straight to the workspace", async () => {
    const user = await newUser();
    const { page, context } = await openPage(browser, { token: user.token, path: "/login" });
    try {
      await page.waitForURL(WEB + "/app");
      await page.getByRole("heading", { name: /Welcome back/ }).waitFor();
      await page.goto(WEB + "/signup");
      await page.waitForURL(WEB + "/app");
    } finally {
      await context.close();
    }
  });

  test("old ?state= links still open the right form", async () => {
    const { page, context } = await openPage(browser, { path: "/app?state=register" });
    try {
      await page.getByRole("heading", { name: "Create your account" }).waitFor();
      await page.goto(WEB + "/app?state=login");
      await page.getByRole("heading", { name: "Log in to your account" }).waitFor();
    } finally {
      await context.close();
    }
  });

  test("wrong password shows an error and stays on the Log in form", async () => {
    const user = await newUser();
    const { page, context } = await openPage(browser, { path: "/login" });
    try {
      await page.getByLabel("Email").fill(user.email);
      await page.getByLabel("Password", { exact: true }).fill("not-the-password");
      await submit(page).click();
      assert.match(await toast(page, "Invalid"), /Invalid email or password/);
      assert.ok(await page.getByRole("heading", { name: "Log in to your account" }).isVisible());
      assert.equal(await page.evaluate(() => localStorage.getItem("token")), null);
    } finally {
      await context.close();
    }
  });

  test("after too many wrong passwords the form shows the lock-out message", async () => {
    const user = await newUser();
    const { page, context } = await openPage(browser, { path: "/login" });
    try {
      await page.getByLabel("Email").fill(user.email);
      for (let i = 0; i < 11; i++) {
        await page.getByLabel("Password", { exact: true }).fill(`wrong-${i}`);
        await submit(page).click();
        await page.waitForFunction(() => !document.querySelector("form button[type=submit]")?.disabled);
      }
      assert.match(await toast(page, "Too many"), /Too many failed log-in attempts/);
    } finally {
      await context.close();
    }
  });

  test("password visibility toggle reveals and hides the password", async () => {
    const { page, context } = await openPage(browser, { path: "/login" });
    try {
      const input = page.getByLabel("Password", { exact: true });
      await input.fill("hunter22");
      assert.equal(await input.getAttribute("type"), "password");
      await page.getByRole("button", { name: "Show password" }).click();
      assert.equal(await input.getAttribute("type"), "text");
      await page.getByRole("button", { name: "Hide password" }).click();
      assert.equal(await input.getAttribute("type"), "password");
    } finally {
      await context.close();
    }
  });

  test("the sign-up form blocks passwords shorter than 6 characters", async () => {
    const { page, context } = await openPage(browser, { path: "/signup" });
    try {
      await page.getByLabel("Full name").fill("Short Pass");
      await page.getByLabel("Email").fill(`short.${uid()}@example.test`);
      await page.getByLabel("Password", { exact: true }).fill("12345");
      await submit(page).click();
      await page.waitForTimeout(600);
      assert.ok(await page.getByRole("heading", { name: "Create your account" }).isVisible(), "still on sign up");
      assert.equal(await page.evaluate(() => localStorage.getItem("token")), null);
    } finally {
      await context.close();
    }
  });
});

describe("session", () => {
  test("session survives a reload; Log out clears it and protects /app", async () => {
    const user = await newUser();
    const { page, context } = await openPage(browser, { token: user.token, path: "/app" });
    try {
      await page.getByRole("heading", { name: /Welcome back/ }).waitFor();
      await page.reload();
      await page.getByRole("heading", { name: /Welcome back/ }).waitFor();
      await page.getByRole("button", { name: "Log out" }).click();
      await page.waitForURL(WEB + "/");
      // The session is cleared once the landing page has rendered (after any
      // unsaved-changes prompt), so wait for it instead of checking instantly.
      await page.waitForFunction(() => localStorage.getItem("token") === null, null, { timeout: 5000 });
      assert.equal(await page.evaluate(() => localStorage.getItem("token")), null, "token removed");
      await page.goto(WEB + "/app");
      await page.getByRole("heading", { name: "Log in to your account" }).waitFor();
    } finally {
      await context.close();
    }
  });

  test("an invalid stored token shows the Log in form (not an endless loader) and is discarded", async () => {
    const { page, context } = await openPage(browser, { token: "not-a-real-token", path: "/app" });
    try {
      await page.getByRole("heading", { name: "Log in to your account" }).waitFor({ timeout: 8000 });
      assert.equal(await page.evaluate(() => localStorage.getItem("token")), null, "a rejected token should be removed");
    } finally {
      await context.close();
    }
  });

  test("signed in, the landing page offers only Go to workspace", async () => {
    const user = await newUser();
    const { page, context } = await openPage(browser, { token: user.token, path: "/" });
    try {
      const header = page.locator("header");
      await header.getByRole("link", { name: "Go to workspace" }).waitFor();
      assert.equal(await page.getByRole("link", { name: /^(Log in|Sign up)/ }).count(), 0, "Log in / Sign up shown to a signed-in user");
      await page.locator("main section").first().getByRole("link", { name: "Go to workspace" }).click();
      await page.waitForURL(WEB + "/app");
    } finally {
      await context.close();
    }
  });

  test("the avatar initials handle names with extra spaces", async () => {
    const user = await newUser({ name: "Ana   Lima" });
    const { page, context } = await openPage(browser, { token: user.token, path: "/app" });
    try {
      await page.getByRole("heading", { name: /Welcome back/ }).waitFor();
      assert.equal((await page.locator("header span.rounded-full").first().innerText()).trim(), "AL");
    } finally {
      await context.close();
    }
  });
});
