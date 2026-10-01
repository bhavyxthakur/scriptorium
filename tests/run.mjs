/**
 * Test runner — boots an isolated copy of the app and runs the test suites.
 *
 *   npm test            → unit + API + end-to-end tests
 *   npm test -- unit    → unit tests only (pure functions; no database or servers needed)
 *   npm test -- api     → API tests only
 *   npm test -- e2e     → browser (end-to-end) tests only
 *   npm test -- e2e 05  → only the test files whose name contains "05"
 *
 * Isolation: the API runs on port 3100 against a separate database
 * ("Scriptorium_test", dropped before and after), with test-only secrets and
 * NO .env file loaded. The frontend runs on port 5174. Your normal dev
 * servers (3000 / 5173) and data are never touched.
 * AI and photo-upload keys are deliberately left unset.
 */
import { spawn, execSync } from "child_process";
import { mkdirSync, readdirSync, rmSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { MongoClient } from "mongodb";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TESTS = path.join(ROOT, "tests");

// Override with TEST_API_PORT / TEST_WEB_PORT / TEST_DB to run two suites side by side.
export const CONFIG = {
  apiPort: Number(process.env.TEST_API_PORT) || 3100,
  webPort: Number(process.env.TEST_WEB_PORT) || 5174,
  mongoUri: "mongodb://localhost:27017",
  mongoDb: process.env.TEST_DB || "Scriptorium_test",
  jwtSecret: "test-only-jwt-secret-not-used-anywhere-else",
};

const suite = process.argv[2] || "all"; // all | unit | api | e2e
const only = process.argv[3]; // optional: run only files whose name contains this text
const children = [];

const log = (msg) => console.log(`\x1b[35m[test-runner]\x1b[0m ${msg}`);

const dropTestDb = async () => {
  const client = await MongoClient.connect(CONFIG.mongoUri, { serverSelectionTimeoutMS: 5000 });
  await client.db(CONFIG.mongoDb).dropDatabase();
  await client.close();
};

const waitFor = async (url, label, timeoutMs = 60_000) => {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`${label} did not start within ${timeoutMs / 1000}s (${url})`);
};

const start = (label, args, options) => {
  const child = spawn(process.execPath, args, { ...options, stdio: ["ignore", "pipe", "pipe"] });
  const prefix = (chunk) =>
    process.env.TEST_VERBOSE && process.stdout.write(`[${label}] ${chunk}`);
  child.stdout.on("data", prefix);
  child.stderr.on("data", (chunk) => process.stderr.write(`[${label}] ${chunk}`));
  children.push(child);
  return child;
};

const stopAll = () => {
  for (const child of children) {
    try {
      if (process.platform === "win32") execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: "ignore" });
      else child.kill("SIGTERM");
    } catch {
      /* already exited */
    }
  }
};

const testFiles = (dir) =>
  readdirSync(path.join(TESTS, dir))
    .filter((f) => f.endsWith(".test.mjs") && (!only || f.includes(only)))
    .map((f) => path.join(TESTS, dir, f));

const runTests = (files, env) =>
  new Promise((resolve) => {
    const runner = spawn(
      process.execPath,
      ["--test", "--test-concurrency=1", "--test-reporter=spec", ...files],
      { cwd: ROOT, env, stdio: "inherit" },
    );
    runner.on("exit", resolve);
  });

// Unit tests import the app's modules directly, so they need no infrastructure.
if (suite === "unit") {
  log(`running ${testFiles("unit").length} unit test files`);
  const code = await runTests(testFiles("unit"), process.env);
  log(code === 0 ? "all tests passed" : `finished with failures (exit ${code})`);
  process.exit(code);
}

let exitCode = 1;
try {
  execSync("node scripts/start-db.mjs", { cwd: ROOT, stdio: "inherit" });
  await dropTestDb();

  // Uploads land in a throwaway temp folder that is deleted after the run.
  const tmpDir = path.join(TESTS, "output", "tmp");
  mkdirSync(tmpDir, { recursive: true });

  // Clean environment: only what the server needs, nothing from the developer's shell.
  const serverEnv = {
    TEMP: tmpDir,
    TMP: tmpDir,
    TMPDIR: tmpDir,
    PATH: process.env.PATH,
    SystemRoot: process.env.SystemRoot,
    PORT: String(CONFIG.apiPort),
    MONGODB_URI: CONFIG.mongoUri,
    MONGODB_DB: CONFIG.mongoDb,
    JWT_SECRET: CONFIG.jwtSecret,
    NODE_ENV: "test",
    // The suites create hundreds of accounts from one machine; the login
    // brute-force limit keeps its real value so it is actually tested.
    RATE_LIMIT_REGISTER: "100000",
    DOTENV_CONFIG_PATH: path.join(TESTS, "no-such-file.env"), // never load a real .env
  };

  log(`starting API on :${CONFIG.apiPort} (db: ${CONFIG.mongoDb})`);
  start("api", [path.join(ROOT, "server", "server.js")], { cwd: TESTS, env: serverEnv });
  await waitFor(`http://localhost:${CONFIG.apiPort}/api/health`, "API");

  const files = [];
  if (suite === "all") files.push(...testFiles("unit"));
  if (suite === "all" || suite === "api") files.push(...testFiles("api"));
  if (suite === "all" || suite === "e2e") {
    log(`starting web app on :${CONFIG.webPort}`);
    start(
      "web",
      [path.join(ROOT, "node_modules", "vite", "bin", "vite.js"), "--config", path.join(TESTS, "e2e", "vite.config.mjs")],
      {
        cwd: path.join(ROOT, "client"),
        env: {
          PATH: process.env.PATH,
          SystemRoot: process.env.SystemRoot,
          TEST_API_PORT: String(CONFIG.apiPort),
          TEST_WEB_PORT: String(CONFIG.webPort),
          ...(process.env.TEST_VERBOSE && { TEST_VERBOSE: "1" }),
        },
      },
    );
    await waitFor(`http://localhost:${CONFIG.webPort}/`, "Web app");
    files.push(...testFiles("e2e"));
  }

  log(`running ${files.length} test files`);
  const testEnv = {
    ...process.env,
    API_URL: `http://localhost:${CONFIG.apiPort}`,
    WEB_URL: `http://localhost:${CONFIG.webPort}`,
    MONGO_URI: CONFIG.mongoUri,
    MONGO_DB: CONFIG.mongoDb,
    JWT_SECRET: CONFIG.jwtSecret,
  };
  exitCode = await runTests(files, testEnv);
} catch (error) {
  console.error(error);
} finally {
  stopAll();
  await dropTestDb().catch(() => {});
  rmSync(path.join(TESTS, "output", "tmp"), { recursive: true, force: true });
  log(exitCode === 0 ? "all tests passed" : `finished with failures (exit ${exitCode})`);
  process.exit(exitCode);
}
