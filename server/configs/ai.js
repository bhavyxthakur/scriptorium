/**
 * AI client — Groq (https://console.groq.com), via the official groq-sdk.
 *
 * Env:
 *   GROQ_API_KEY   – required for AI features (keys start with "gsk_")
 *   GROQ_MODEL     – optional; if unset, the best available chat model on the
 *                    account is chosen automatically (so a retired model never
 *                    breaks the app)
 *   GROQ_BASE_URL  – optional override of the API endpoint
 *
 * The client is created lazily, so the server starts without AI configured;
 * only the AI endpoints fail, with a clear 503 message.
 */
import Groq from "groq-sdk";
import { HttpError } from "../utils/httpError.js";

let client = null;
let modelPromise = null;

// Preferred general-purpose chat models, best first. Only ones the key can
// actually see are used; unknown future models still work via the fallback.
const PREFERRED_MODELS = [
  "llama-3.3-70b-versatile",
  "openai/gpt-oss-120b",
  "meta-llama/llama-4-maverick-17b-128e-instruct",
  "openai/gpt-oss-20b",
  "meta-llama/llama-4-scout-17b-16e-instruct",
  "llama-3.1-8b-instant",
];
// Groq also serves speech, TTS and safety models — never pick those for chat.
const NON_CHAT = /whisper|tts|playai|orpheus|guard|distil|compound|allam/i;

export const getAI = () => {
  if (!process.env.GROQ_API_KEY) {
    const hint = process.env.OPENAI_API_KEY ? " (rename OPENAI_API_KEY to GROQ_API_KEY in server/.env)" : "";
    throw new HttpError(503, `AI features are not configured: set GROQ_API_KEY on the server${hint}`);
  }
  client ??= new Groq({
    apiKey: process.env.GROQ_API_KEY,
    ...(process.env.GROQ_BASE_URL && { baseURL: process.env.GROQ_BASE_URL }),
    maxRetries: 1,
    timeout: 60_000,
  });
  return client;
};

/** The chat model to use: GROQ_MODEL, or the best one available to this key. */
export const getModel = () => {
  if (process.env.GROQ_MODEL) return Promise.resolve(process.env.GROQ_MODEL);
  modelPromise ??= getAI()
    .models.list()
    .then(({ data }) => {
      const chat = data.filter((m) => m.active !== false && !NON_CHAT.test(m.id));
      const preferred = PREFERRED_MODELS.find((id) => chat.some((m) => m.id === id));
      const pick = preferred || chat.sort((a, b) => (b.context_window || 0) - (a.context_window || 0))[0]?.id;
      if (!pick) throw new HttpError(503, "No Groq chat model is available for this API key");
      console.log(`[ai] Using Groq model: ${pick}`);
      return pick;
    })
    .catch((error) => {
      modelPromise = null; // retry on the next request
      throw error;
    });
  return modelPromise;
};

/** True for errors returned by the Groq API (as opposed to our own errors). */
export const isProviderError = (error) => error instanceof Groq.APIError;

// Where the settings live, for messages that tell the developer what to change.
const ENV_HINT = process.env.VERCEL ? "the Vercel project's Environment Variables" : "server/.env";

// Turn Groq failures into messages that say what to fix.
export const aiErrorMessage = (error) => {
  const status = error?.status;
  const body = error?.error?.error ?? error?.error ?? {};
  const code = body.code || "";
  const detail = (body.message || error?.message || "").replace(/^\d{3}\s*/, "");

  if (status === 401 || code === "invalid_api_key")
    return `Groq rejected the API key. Check GROQ_API_KEY in ${ENV_HINT} (it should start with "gsk_"). (${detail})`;
  if (status === 403)
    return `Groq denied access for this API key or account. (${detail})`;
  if (status === 404 || code === "model_not_found" || code === "model_decommissioned" || /decommissioned|does not exist/i.test(detail))
    return `The Groq model is not available (${detail}). Remove GROQ_MODEL from ${ENV_HINT} to pick one automatically, or choose one from console.groq.com/docs/models.`;
  if (status === 413 || code === "request_too_large")
    return "The request is too large for this Groq model. Try a shorter resume or job description.";
  if (status === 429 || code === "rate_limit_exceeded")
    return "Groq rate limit reached (free-tier limits are per minute and per day) — wait a moment and try again.";
  if (status >= 500) return "Groq is having problems right now — try again shortly.";
  if (!status && /fetch|network|ENOTFOUND|ECONNREFUSED|timed out/i.test(detail))
    return "Could not reach Groq. Check your internet connection (or GROQ_BASE_URL).";
  return detail || "AI request failed";
};
