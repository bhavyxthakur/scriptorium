/**
 * Groq key diagnostics — `npm run test:ai`
 *
 * Reads GROQ_API_KEY (and optional GROQ_MODEL / GROQ_BASE_URL) from server/.env
 * and runs 15 requests to find out exactly why AI features work or fail:
 *
 *   Part A — straight to Groq (7 requests, GET + POST)
 *   Part B — through Scriptorium's own API (8 requests; needs `npm run dev` running)
 *
 * Every failure is explained in plain language with the fix. The key itself is
 * never printed — only its first 4 characters and length.
 *
 * Options:  ENV_FILE=path/to/file.env      use a different env file
 *           API_URL=http://localhost:3000  where the app's API runs (Part B)
 */
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const envFile = process.env.ENV_FILE || path.join(ROOT, "server", ".env");
dotenv.config({ path: envFile, quiet: true });

const RAW_KEY = process.env.GROQ_API_KEY || "";
const KEY = RAW_KEY.trim().replace(/^["']|["']$/g, "");
const BASE = (process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1").replace(/\/?$/, "/");
const CONFIGURED_MODEL = (process.env.GROQ_MODEL || "").trim();
const APP = (process.env.API_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/$/, "");

// Same model choice as server/configs/ai.js, so this test uses what the app will use.
const PREFERRED = ["llama-3.3-70b-versatile", "openai/gpt-oss-120b", "meta-llama/llama-4-maverick-17b-128e-instruct", "openai/gpt-oss-20b", "meta-llama/llama-4-scout-17b-16e-instruct", "llama-3.1-8b-instant"];
const NON_CHAT = /whisper|tts|playai|orpheus|guard|distil|compound|allam/i;

/* ───────────────────────────── output helpers ───────────────────────────── */
const c = { red: (s) => `\x1b[31m${s}\x1b[0m`, green: (s) => `\x1b[32m${s}\x1b[0m`, yellow: (s) => `\x1b[33m${s}\x1b[0m`, dim: (s) => `\x1b[2m${s}\x1b[0m`, bold: (s) => `\x1b[1m${s}\x1b[0m` };
const results = [];
const diagnoses = new Map(); // reason → fix (deduplicated)

const record = (n, name, ok, detail, diag) => {
  results.push({ n, name, ok });
  const mark = ok === null ? c.yellow("SKIP") : ok ? c.green("PASS") : c.red("FAIL");
  console.log(`${String(n).padStart(2)}. ${mark}  ${name}${detail ? c.dim(`  — ${detail}`) : ""}`);
  if (diag) diagnoses.set(diag.reason, diag.fix);
};

/* ───────────────────────── explaining Groq errors ───────────────────────── */
const errorInfo = (status, body) => {
  const err = body?.error ?? body ?? {};
  return { status, message: String(err.message || (typeof body === "string" ? body : "") || "").slice(0, 300), code: String(err.code || err.type || "") };
};

const explain = ({ status, message, code }, model) => {
  const m = message.toLowerCase();
  if (status === 401 || code === "invalid_api_key" || m.includes("invalid api key"))
    return { reason: "Groq says the API key is invalid (wrong, incomplete, revoked, or copied with extra characters).", fix: "Create a new key at https://console.groq.com/keys and paste it into server/.env as GROQ_API_KEY=gsk_... (no quotes, no spaces)." };
  if (status === 403 || m.includes("restricted") || m.includes("permission"))
    return { reason: "Groq refused access for this key/organisation (the account or organisation is restricted).", fix: "Check the account at https://console.groq.com, or create a key under a different account." };
  if (code === "model_decommissioned" || m.includes("decommissioned"))
    return { reason: `The model "${model}" has been retired by Groq.`, fix: "Delete the GROQ_MODEL line from server/.env — the app then picks a current model automatically." };
  if (status === 404 || code === "model_not_found" || m.includes("does not exist"))
    return { reason: `The model "${model}" does not exist or isn't available to this key.`, fix: "Delete GROQ_MODEL from server/.env (automatic choice) or pick an id from test 1's list / console.groq.com/docs/models." };
  if (status === 413 || code === "request_too_large")
    return { reason: "The request is larger than this model's per-request token limit.", fix: "Use a model with a bigger context window, or shorten the input." };
  if (status === 429 || code === "rate_limit_exceeded")
    return { reason: "The key works, but Groq's free-tier rate limit (per minute or per day) is used up.", fix: "Wait a minute and run the test again; limits are listed at https://console.groq.com/settings/limits." };
  if (status === 400 && (m.includes("json") || code === "json_validate_failed"))
    return { reason: "The model could not produce valid JSON in JSON mode (needed by the AI Enhancer and PDF import).", fix: "Try another model by setting GROQ_MODEL, e.g. llama-3.3-70b-versatile." };
  if (status >= 500)
    return { reason: "Groq had a temporary server error.", fix: "Try again in a few minutes (status: https://groqstatus.com)." };
  return { reason: `Groq rejected the request (HTTP ${status}${code ? `, ${code}` : ""}): ${message || "no details"}`, fix: "Read the message above and check GROQ_API_KEY / GROQ_MODEL in server/.env." };
};

/* ───────────────────────────── HTTP helpers ───────────────────────────── */
const request = async (method, url, { headers = {}, body, timeout = 45_000 } = {}) => {
  const started = Date.now();
  try {
    const res = await fetch(url, {
      method,
      headers: { ...(body !== undefined && { "Content-Type": "application/json" }), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeout),
    });
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      json = text;
    }
    return { ok: res.ok, status: res.status, body: json, ms: Date.now() - started };
  } catch (error) {
    const cause = error.cause?.code || error.cause?.errors?.[0]?.code;
    const reason = error.name === "TimeoutError" ? "timed out" : cause || error.cause?.message || error.message;
    return { ok: false, status: 0, error: reason, ms: Date.now() - started };
  }
};

const networkDiag = (error, where) => ({
  reason: `Could not reach ${where} (${error}). The address is wrong, you're offline, or a firewall/proxy is blocking it.`,
  fix: where.includes("localhost") ? "Start the app with `npm run dev` in another terminal, then run this test again." : "Check your internet connection (and GROQ_BASE_URL if you set it).",
});

const auth = { Authorization: `Bearer ${KEY}` };
let MODEL = CONFIGURED_MODEL;
const chat = (messages, extra = {}) => request("POST", `${BASE}chat/completions`, { headers: auth, body: { model: MODEL, messages, max_tokens: 200, ...extra } });

/* ───────────────────────────── configuration check ───────────────────────────── */
console.log(c.bold("\nScriptorium — Groq key diagnostics\n"));
console.log(`Env file : ${envFile}`);
console.log(`Key      : ${KEY ? `${KEY.slice(0, 4)}… (${KEY.length} characters)` : c.red("GROQ_API_KEY not set")}`);
console.log(`Endpoint : ${BASE}`);
console.log(`Model    : ${CONFIGURED_MODEL || "automatic (best available)"}\n`);

const configProblems = [];
if (!KEY && process.env.OPENAI_API_KEY)
  configProblems.push(["server/.env still uses the old name OPENAI_API_KEY; the app now reads GROQ_API_KEY.", "Rename the line to GROQ_API_KEY=gsk_... and delete OPENAI_BASE_URL and OPENAI_MODEL."]);
else if (!KEY || /replace_me|your|xxx/i.test(KEY))
  configProblems.push(["GROQ_API_KEY is empty or still a placeholder.", "Create a key at https://console.groq.com/keys and add GROQ_API_KEY=gsk_... to server/.env."]);
if (RAW_KEY && RAW_KEY !== KEY) configProblems.push(["The key has quotes or spaces around it.", "Write it as GROQ_API_KEY=gsk_... with nothing else on the line."]);
if (/\s/.test(KEY)) configProblems.push(["The key contains spaces or a line break.", "Re-copy the key so it is one unbroken string."]);
if (KEY && !KEY.startsWith("gsk_")) {
  const kind = KEY.startsWith("AIza") || KEY.startsWith("AQ.") ? "a Google (Gemini) key" : KEY.startsWith("sk-") ? "an OpenAI key" : "not a Groq key";
  configProblems.push([`GROQ_API_KEY looks like ${kind} — Groq keys start with "gsk_". Other providers' keys are always rejected by Groq.`, "Create a Groq key at https://console.groq.com/keys and paste it into GROQ_API_KEY."]);
}
if (process.env.OPENAI_BASE_URL || process.env.OPENAI_MODEL)
  configProblems.push(["server/.env still contains OPENAI_BASE_URL / OPENAI_MODEL from the old Gemini setup. They are ignored now.", "Delete those lines (optional GROQ_MODEL replaces OPENAI_MODEL)."]);
for (const [reason, fix] of configProblems) diagnoses.set(reason, fix);
if (configProblems.length) console.log(c.yellow(`Configuration warnings: ${configProblems.length} (explained at the end)\n`));

/* ───────────────────────────── Part A: Groq ───────────────────────────── */
console.log(c.bold("Part A — direct requests to Groq"));
let chatModels = [];

// 1. GET model list — proves the key is accepted at all
{
  const r = await request("GET", `${BASE}models`, { headers: auth });
  if (r.status === 0) record(1, "GET /models  (is the key accepted?)", false, r.error, networkDiag(r.error, BASE));
  else if (r.ok) {
    chatModels = (r.body?.data || []).filter((m) => m.active !== false && !NON_CHAT.test(m.id));
    record(1, "GET /models  (is the key accepted?)", true, `${chatModels.length} chat models available, ${r.ms} ms`);
  } else record(1, "GET /models  (is the key accepted?)", false, `HTTP ${r.status}`, explain(errorInfo(r.status, r.body), MODEL));
}

// 2. Which model will the app use?
{
  const ids = chatModels.map((m) => m.id);
  if (!chatModels.length) {
    record(2, "Choose chat model", null, "no model list (test 1 failed)");
    MODEL ||= PREFERRED[0];
  } else if (CONFIGURED_MODEL) {
    const ok = ids.includes(CONFIGURED_MODEL);
    record(2, `GROQ_MODEL "${CONFIGURED_MODEL}" is available`, ok, ok ? "" : "not in this key's model list",
      ok ? null : { reason: `GROQ_MODEL "${CONFIGURED_MODEL}" isn't offered to this key (misspelt or retired).`, fix: `Delete GROQ_MODEL from server/.env (automatic choice) or use one of: ${ids.slice(0, 6).join(", ")}` });
  } else {
    MODEL = PREFERRED.find((id) => ids.includes(id)) || [...chatModels].sort((a, b) => (b.context_window || 0) - (a.context_window || 0))[0].id;
    record(2, "Automatic model choice", true, `the app will use "${MODEL}"`);
  }
}

// 3. GET the chosen model's details
{
  const r = await request("GET", `${BASE}models/${encodeURIComponent(MODEL)}`, { headers: auth });
  if (r.ok) record(3, `GET /models/${MODEL}`, true, r.body?.context_window ? `context window ${r.body.context_window.toLocaleString()} tokens` : `${r.ms} ms`);
  else if (r.status === 0) record(3, `GET /models/${MODEL}`, false, r.error, networkDiag(r.error, BASE));
  else record(3, `GET /models/${MODEL}`, false, `HTTP ${r.status}`, explain(errorInfo(r.status, r.body), MODEL));
}

const chatTest = async (n, name, messages, extra, check) => {
  const r = await chat(messages, extra);
  if (r.status === 0) return record(n, name, false, r.error, networkDiag(r.error, BASE));
  if (!r.ok) return record(n, name, false, `HTTP ${r.status}`, explain(errorInfo(r.status, r.body), MODEL));
  const content = r.body?.choices?.[0]?.message?.content ?? "";
  const verdict = check ? check(content) : { ok: Boolean(content.trim()) };
  record(n, name, verdict.ok, verdict.ok ? `${r.ms} ms · "${content.trim().slice(0, 40).replace(/\s+/g, " ")}"` : verdict.detail, verdict.ok ? null : verdict.diag);
};

// 4. POST minimal chat — can the key actually generate text?
await chatTest(4, "POST chat/completions  (simple reply)", [{ role: "user", content: "Reply with exactly: OK" }]);

// 5. POST with JSON mode — required by the AI Enhancer and PDF import (Groq needs "json" in the prompt)
await chatTest(5, "POST chat/completions  (JSON mode)", [{ role: "user", content: 'Return this JSON object: {"ok": true, "skills": ["a","b"]}' }], { response_format: { type: "json_object" } }, (text) => {
  try {
    JSON.parse(text.trim());
    return { ok: true };
  } catch {
    return { ok: false, detail: "reply was not valid JSON", diag: { reason: "The model replied, but not with valid JSON in JSON mode.", fix: "Set GROQ_MODEL to a model that supports JSON mode, e.g. llama-3.3-70b-versatile." } };
  }
});

// 6. POST with a system prompt — same shape as "AI Enhance summary"
await chatTest(6, "POST chat/completions  (system prompt, like AI Enhance)", [
  { role: "system", content: "You rewrite resume summaries in one sentence. Return only the text." },
  { role: "user", content: "student who knows react and node, did internship" },
]);

// 7. POST a longer input — similar size to a real resume
await chatTest(7, "POST chat/completions  (resume-sized input)", [
  { role: "user", content: `Summarise this resume in one line:\n${"Software engineer with React, Node.js and MongoDB experience. Built dashboards and APIs. ".repeat(40)}` },
]);

/* ───────────────────────────── Part B: through the app ───────────────────────────── */
console.log(c.bold("\nPart B — the same key used through Scriptorium's API"));
const health = await request("GET", `${APP}/api/health`, { timeout: 4000 });
if (!health.ok) {
  record(8, "GET /api/health", false, health.error || `HTTP ${health.status}`, networkDiag(health.error || health.status, APP));
  for (const [n, name] of [[9, "POST /api/users/register"], [10, "POST /api/resumes/create"], [11, "PUT /api/resumes/update"], [12, "POST /api/ai/enhance-pro-sum"], [13, "POST /api/ai/enhance-job-desc"], [14, "POST /api/ai/analyze"], [15, "POST /api/ai/upload-resume"]])
    record(n, name, null, "app not running");
} else {
  record(8, "GET /api/health", true, `${health.ms} ms`);
  const email = `ai.key.check.${Date.now()}@example.com`;
  const reg = await request("POST", `${APP}/api/users/register`, { body: { name: "AI Key Check", email, password: "Check12345" } });
  record(9, "POST /api/users/register  (temporary test account)", reg.ok, reg.ok ? email : `HTTP ${reg.status} ${reg.body?.message || ""}`);
  const H = { Authorization: reg.body?.token || "" };

  const created = await request("POST", `${APP}/api/resumes/create`, { headers: H, body: { title: "AI key check" } });
  record(10, "POST /api/resumes/create", created.ok, created.ok ? "" : `HTTP ${created.status}`);
  const resumeId = created.body?.resume?._id;

  const filled = await request("PUT", `${APP}/api/resumes/update`, {
    headers: H,
    body: {
      resumeId,
      resumeData: {
        professional_summary: "Computer science student with React and Node.js experience.",
        skills: ["React", "Node.js", "MongoDB"],
        experience: [{ company: "Acme", position: "Intern", start_date: "2025-06", end_date: "2025-08", description: "Worked on the dashboard." }],
      },
    },
  });
  record(11, "PUT /api/resumes/update  (sample content)", filled.ok, filled.ok ? "" : `HTTP ${filled.status}`);

  const appAi = async (n, name, pathName, body, pick) => {
    const r = await request("POST", `${APP}${pathName}`, { headers: H, body, timeout: 90_000 });
    if (r.ok) return record(n, name, true, `${r.ms} ms · ${pick(r.body)}`);
    const msg = r.body?.message || r.error || `HTTP ${r.status}`;
    const diag = /not configured/i.test(msg)
      ? { reason: "The running server doesn't see GROQ_API_KEY.", fix: "Save server/.env and restart `npm run dev` — the server only reads .env when it starts." }
      : /too quickly|using the ai features/i.test(msg)
        ? { reason: "Scriptorium's own AI rate limit was hit (30 requests / 10 min per user).", fix: "Wait a few minutes and try again." }
        : { reason: `The app reported: ${msg}`, fix: "Follow the fix shown in the message (it comes from the app's Groq error handling)." };
    record(n, name, false, `HTTP ${r.status} · ${msg.slice(0, 90)}`, diag);
  };

  await appAi(12, "POST /api/ai/enhance-pro-sum", "/api/ai/enhance-pro-sum", { userContent: "student who knows react and node" }, (b) => `"${String(b.enhancedContent).slice(0, 40)}…"`);
  await appAi(13, "POST /api/ai/enhance-job-desc", "/api/ai/enhance-job-desc", { userContent: "enhance: worked on the dashboard as an intern at Acme" }, (b) => `"${String(b.enhancedContent).slice(0, 40)}…"`);
  await appAi(14, "POST /api/ai/analyze  (AI Enhancer)", "/api/ai/analyze", { resumeId, jobDescription: "Frontend developer: React, TypeScript, REST APIs, testing." }, (b) => `score ${b.analysis?.score}, job match ${b.analysis?.job_match}`);
  await appAi(15, "POST /api/ai/upload-resume  (PDF import)", "/api/ai/upload-resume", { title: "Imported by AI key check", resumeText: "Priya Sharma, Software Engineer. Email priya@example.com. Skills: React, Node.js. Experience: Intern at Acme 2025, built dashboards. Education: B.E. Computer Science, Chitkara University, 2027." }, (b) => `resume ${b.resumeId}`);

  // Remove the resumes this test created (the temporary account itself stays; it holds no data).
  const mine = await request("GET", `${APP}/api/users/resumes`, { headers: H });
  for (const r of mine.body?.resumes || []) await request("DELETE", `${APP}/api/resumes/delete/${r._id}`, { headers: H });
}

/* ───────────────────────────── summary ───────────────────────────── */
const passed = results.filter((r) => r.ok === true).length;
const failed = results.filter((r) => r.ok === false).length;
const skipped = results.filter((r) => r.ok === null).length;
console.log(c.bold(`\nResult: ${c.green(`${passed} passed`)}, ${failed ? c.red(`${failed} failed`) : "0 failed"}, ${skipped} skipped\n`));

if (diagnoses.size) {
  console.log(c.bold("Why it is failing, and how to fix it:"));
  let i = 1;
  for (const [reason, fix] of diagnoses) console.log(`\n ${i++}. ${c.red(reason)}\n    ${c.green("Fix:")} ${fix}`);
  console.log();
} else if (!failed) {
  console.log(c.green("Everything works — Scriptorium's AI features will run with this Groq key.\n"));
}
// exitCode (not process.exit) lets pending network handles close cleanly on Windows.
process.exitCode = failed ? 1 : 0;
