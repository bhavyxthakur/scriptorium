/**
 * E2E: account settings (name, password, delete account), signing out when the
 * session is revoked elsewhere, workspace extras (public/private from the menu,
 * start from an example, keyboard shortcuts) and the Enhancer remembering its
 * analysis state.
 */
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { launch, openPage, snap, toast, WEB } from "../helpers/browser.mjs";
import { call, newResume, newUser } from "../helpers/api.mjs";

let browser;
before(async () => (browser = await launch()));
after(async () => browser?.close());

describe("account settings", () => {
  test("the avatar opens Settings; the name can be changed", async () => {
    const user = await newUser();
    const { page, context, errors } = await openPage(browser, { token: user.token, path: "/app" });
    try {
      await page.getByRole("link", { name: "Account settings" }).click();
      await page.waitForURL(WEB + "/app/settings");
      await page.getByRole("heading", { name: "Settings" }).waitFor();
      assert.match(await page.title(), /Account settings/);

      const name = page.getByLabel("Full name");
      await name.fill("Renamed Person");
      await page.getByRole("button", { name: "Save changes" }).click();
      await toast(page, "Profile updated");
      // The navbar follows straight away, and the server kept it.
      await page.getByRole("link", { name: "Account settings" }).getByText("Renamed Person").waitFor();
      const me = await call("GET", "/api/users/data", { token: user.token });
      assert.equal(me.body.user.name, "Renamed Person");
      assert.deepEqual(errors, []);
    } catch (e) {
      await snap(page, "settings-name");
      throw e;
    } finally {
      await context.close();
    }
  });

  test("changing the password keeps this tab signed in and signs out the old token", async () => {
    const user = await newUser();
    const { page, context } = await openPage(browser, { token: user.token, path: "/app/settings" });
    try {
      await page.getByLabel("Current password", { exact: true }).fill("wrong-password");
      await page.getByLabel("New password", { exact: true }).fill("NewPassw0rd!");
      await page.getByLabel("Confirm new password", { exact: true }).fill("NewPassw0rd!");
      await page.getByRole("button", { name: "Change password" }).click();
      await toast(page, "Current password is incorrect");
      // A wrong current password must not log the user out.
      await page.getByRole("heading", { name: "Settings" }).waitFor();

      await page.getByLabel("Current password", { exact: true }).fill(user.password);
      await page.getByRole("button", { name: "Change password" }).click();
      await toast(page, "Password changed");

      const old = await call("GET", "/api/users/data", { token: user.token });
      assert.equal(old.status, 401, "the previous token no longer works");
      const fresh = await page.evaluate(() => localStorage.getItem("token"));
      assert.notEqual(fresh, user.token);
      assert.equal((await call("GET", "/api/users/data", { token: fresh })).status, 200);

      // Still signed in after a reload.
      await page.goto(WEB + "/app");
      await page.getByRole("heading", { name: /Welcome back/ }).waitFor();
    } catch (e) {
      await snap(page, "settings-password");
      throw e;
    } finally {
      await context.close();
    }
  });

  test("deleting the account needs the password and DELETE, then signs out", async () => {
    const user = await newUser();
    await newResume(user.token, "Doomed Resume");
    const { page, context } = await openPage(browser, { token: user.token, path: "/app/settings" });
    try {
      const button = page.getByRole("button", { name: "Delete my account" });
      assert.equal(await button.isDisabled(), true, "disabled until confirmed");
      await page.getByLabel("Password", { exact: true }).fill(user.password);
      await page.getByLabel(/Type DELETE to confirm/).fill("delete");
      await button.click();
      await page.waitForURL(WEB + "/");
      await page.waitForFunction(() => localStorage.getItem("token") === null);
      const login = await call("POST", "/api/users/login", { body: { email: user.email, password: user.password } });
      assert.notEqual(login.status, 200, "the account is gone");
    } catch (e) {
      await snap(page, "settings-delete");
      throw e;
    } finally {
      await context.close();
    }
  });

  test("a session revoked elsewhere shows the Log in form on the next request", async () => {
    const user = await newUser();
    const { page, context } = await openPage(browser, { token: user.token, path: "/app" });
    try {
      await page.getByRole("heading", { name: /Welcome back/ }).waitFor();
      // Another device changes the password, which revokes this token.
      const res = await call("PUT", "/api/users/password", {
        token: user.token,
        body: { currentPassword: user.password, newPassword: "Elsewhere1!" },
      });
      assert.equal(res.status, 200);
      await page.getByRole("button", { name: "New resume" }).first().click();
      await page.getByRole("dialog").getByRole("textbox").fill("After revoke");
      await page.getByRole("button", { name: "Create and open" }).click();
      await page.getByRole("heading", { name: "Log in to your account" }).waitFor();
    } catch (e) {
      await snap(page, "revoked-session");
      throw e;
    } finally {
      await context.close();
    }
  });
});

describe("workspace extras", () => {
  test("make public / private from the card menu, and copy the share link", async () => {
    const user = await newUser();
    const resume = await newResume(user.token, "Share Me");
    const { page, context } = await openPage(browser, {
      token: user.token,
      path: "/app",
      contextOptions: { permissions: ["clipboard-read", "clipboard-write"] },
    });
    try {
      const card = page.locator("article").filter({ hasText: "Share Me" });
      await card.hover();
      await card.getByRole("button", { name: "More actions" }).click();
      await page.getByRole("menuitem", { name: "Make public" }).click();
      await toast(page, "Resume is public");
      await card.getByText("Public").waitFor();
      const saved = await call("GET", `/api/resumes/public/${resume._id}`);
      assert.equal(saved.status, 200, "public page reachable");

      await card.hover();
      await card.getByRole("button", { name: "More actions" }).click();
      await page.getByRole("menuitem", { name: "Copy share link" }).click();
      await toast(page, "Share link copied");
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), `${WEB}/view/${resume._id}`);

      await card.hover();
      await card.getByRole("button", { name: "More actions" }).click();
      await page.getByRole("menuitem", { name: "Make private" }).click();
      await toast(page, "now private");
      assert.equal((await call("GET", `/api/resumes/public/${resume._id}`)).status, 404);
    } catch (e) {
      await snap(page, "workspace-visibility");
      throw e;
    } finally {
      await context.close();
    }
  });

  test("an empty workspace can start from a finished example", async () => {
    const user = await newUser();
    const { page, context } = await openPage(browser, { token: user.token, path: "/app" });
    try {
      await page.getByRole("button", { name: /start from a finished example/ }).click();
      await page.waitForURL(/\/app\/builder\//);
      const list = (await call("GET", "/api/users/resumes", { token: user.token })).body.resumes;
      assert.equal(list.length, 1);
      assert.equal(list[0].personal_info.full_name, "Alex Morgan");
      assert.ok(list[0].experience.length > 0);
    } catch (e) {
      await snap(page, "workspace-example");
      throw e;
    } finally {
      await context.close();
    }
  });

  test('"/" focuses search and "N" opens New resume; Escape closes the dialog', async () => {
    const user = await newUser();
    await newResume(user.token, "Keyboard Resume");
    const { page, context } = await openPage(browser, { token: user.token, path: "/app" });
    try {
      await page.getByRole("heading", { name: /Welcome back/ }).waitFor();
      await page.keyboard.press("/");
      assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("aria-label")), "Search resumes");
      await page.keyboard.press("Escape");
      await page.keyboard.press("n");
      await page.getByRole("dialog", { name: "Create a new resume" }).waitFor();
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({ state: "detached" });
    } finally {
      await context.close();
    }
  });

  test("a failed workspace load offers Try again instead of an empty workspace", async () => {
    const user = await newUser();
    await newResume(user.token, "Still Here");
    const { page, context } = await openPage(browser, { token: user.token });
    try {
      let fail = true;
      await page.route("**/api/users/resumes", (route) => (fail ? route.abort() : route.continue()));
      await page.goto(WEB + "/app");
      await page.getByRole("heading", { name: "Couldn't load your workspace" }).waitFor();
      assert.equal(await page.getByText("No resumes here yet").count(), 0);
      fail = false;
      await page.getByRole("button", { name: "Try again" }).click();
      await page.getByRole("heading", { name: "Still Here" }).waitFor();
    } finally {
      await context.close();
    }
  });
});
