/**
 * Browser helpers for end-to-end tests (Playwright driving Microsoft Edge or Chrome).
 *
 *   PW_CHANNEL=chrome npm test -- e2e   → use Chrome instead of Edge
 *   HEADED=1 npm test -- e2e            → watch the browser while tests run
 */
import { mkdirSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { chromium } from "playwright-core";

export const WEB = process.env.WEB_URL || "http://localhost:5174";
const OUTPUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../output");

export const launch = () =>
  chromium.launch({ channel: process.env.PW_CHANNEL || "msedge", headless: !process.env.HEADED });

/**
 * Open a page in a fresh browser context (own cookies/localStorage).
 * `token` logs the user in by seeding localStorage before any script runs.
 * `contextOptions` is passed to Playwright (e.g. { reducedMotion: "reduce" }).
 * Returns { context, page, errors } — `errors` collects uncaught exceptions and
 * console errors (network 4xx/5xx "Failed to load resource" noise is excluded,
 * since several tests deliberately trigger error responses).
 */
export const openPage = async (browser, { token, viewport, path: startPath, contextOptions } = {}) => {
  const context = await browser.newContext({ viewport: viewport || { width: 1440, height: 900 }, ...contextOptions });
  if (token) {
    await context.addInitScript((t) => {
      if (!sessionStorage.getItem("__seeded")) {
        localStorage.setItem("token", t);
        sessionStorage.setItem("__seeded", "1");
      }
    }, token);
  }
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !m.text().startsWith("Failed to load resource")) errors.push(`console: ${m.text()}`);
  });
  if (startPath) await page.goto(WEB + startPath);
  return { context, page, errors };
};

/** Save a screenshot to tests/output/ (useful when a test fails). */
export const snap = async (page, name) => {
  mkdirSync(OUTPUT, { recursive: true });
  await page.screenshot({ path: path.join(OUTPUT, `${name}.png`), fullPage: true }).catch(() => {});
};

/** Wait for a react-hot-toast message containing `text` and return its text. */
export const toast = async (page, text) => {
  const el = page.locator('[role="status"]').filter({ hasText: text }).first();
  await el.waitFor({ state: "visible", timeout: 8000 });
  return el.innerText();
};

/** Count pages in a PDF buffer produced by page.pdf(). */
export const pdfPageCount = (buffer) => (buffer.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
