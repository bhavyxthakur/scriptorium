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
 * only the AI endpoints fail, with a 503 message.
 *
 * Messages that name server settings (GROQ_API_KEY, GROQ_MODEL, …) are shown
 * only outside production; in production users get a generic message and the
 * detail is logged on the server (see utils/env.js).
 */
import Groq from "groq-sdk";
import { HttpError } from "../utils/httpError.js";
import { configMessage, isProduction } from "../utils/env.js";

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

/** Shown to end users in production whenever the AI is misconfigured. */
export const AI_UNAVAILABLE = "AI features are temporarily unavailable. Please try again later.";
export const AI_TIMEOUT = "The AI took too long to respond. Please try again.";
export const AI_INVALID_RESULT = "The AI couldn't produce a valid result. Please try again.";

// Vercel stops the function after 60 s (maxDuration in vercel.json). There, one
// attempt of at most 25 s (plus at most 10 s for the one-off model lookup) keeps
// every AI request well under that limit, so the user gets a clear timeout
// message instead of a platform error. Elsewhere one retry is allowed.
const timeouts = () =>
  process.env.VERCEL ? { timeout: 25_000, maxRetries: 0 } : { timeout: 60_000, maxRetries: 1 };

export const getAI = () => {
  if (!process.env.GROQ_API_KEY) {
    const hint = process.env.OPENAI_API_KEY ? " (rename OPENAI_API_KEY to GROQ_API_KEY in server/.env)" : "";
    throw new HttpError(503, configMessage(`AI features are not configured: set GROQ_API_KEY on the server${hint}`, AI_UNAVAILABLE));
  }
  client ??= new Groq({
    apiKey: process.env.GROQ_API_KEY,
    ...(process.env.GROQ_BASE_URL && { baseURL: process.env.GROQ_BASE_URL }),
    ...timeouts(),
  });
  return client;
};

/** The chat model to use: GROQ_MODEL, or the best one available to this key. */
export const getModel = () => {
  if (process.env.GROQ_MODEL) return Promise.resolve(process.env.GROQ_MODEL);
  modelPromise ??= getAI()
    .models.list({ timeout: 10_000 })
    .then(({ data }) => {
      const chat = data.filter((m) => m.active !== false && !NON_CHAT.test(m.id));
      const preferred = PREFERRED_MODELS.find((id) => chat.some((m) => m.id === id));
      const pick = preferred || chat.sort((a, b) => (b.context_window || 0) - (a.context_window || 0))[0]?.id;
      if (!pick) throw new HttpError(503, configMessage("No Groq chat model is available for this API key", AI_UNAVAILABLE));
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

/** The provider's error body ({ message, code, failed_generation, … }), whatever its nesting. */
export const providerErrorBody = (error) => {
  const body = error?.error?.error ?? error?.error;
  return body && typeof body === "object" ? body : {};
};

/**
 * Turn Groq failures into messages for the user. Problems with the server's
 * settings say what to fix outside production and are generic in production.
 */
export const aiErrorMessage = (error) => {
  const status = error?.status;
  const body = providerErrorBody(error);
  const code = typeof body.code === "string" ? body.code : "";
  const detail = String(body.message || error?.message || "").replace(/^\d{3}\s*/, "");
  const config = (message) => configMessage(message, AI_UNAVAILABLE);

  if (error instanceof Groq.APIConnectionTimeoutError || (!status && /timed out|timeout/i.test(detail))) return AI_TIMEOUT;
  if (status === 401 || code === "invalid_api_key")
    return config(`Groq rejected the API key. Check GROQ_API_KEY in ${ENV_HINT} (it should start with "gsk_"). (${detail})`);
  if (status === 403) return config(`Groq denied access for this API key or account. (${detail})`);
  if (status === 404 || code === "model_not_found" || code === "model_decommissioned" || /decommissioned|does not exist/i.test(detail))
    return config(`The Groq model is not available (${detail}). Remove GROQ_MODEL from ${ENV_HINT} to pick one automatically, or choose one from console.groq.com/docs/models.`);
  if (code === "json_validate_failed") return AI_INVALID_RESULT;
  if (code === "context_length_exceeded" || /context length|context window|maximum context/i.test(detail))
    return "This is too much text for the AI to handle at once. Try a shorter resume or job description.";
  if (status === 413 || code === "request_too_large")
    return "The request is too large for the AI. Try a shorter resume or job description.";
  if (status === 429 || code === "rate_limit_exceeded")
    return "The AI rate limit was reached (limits are per minute and per day). Please wait a moment and try again.";
  if (status >= 500) return "The AI service is having problems right now. Please try again shortly.";
  if (error instanceof Groq.APIConnectionError || (!status && /fetch|network|connection|ENOTFOUND|ECONNREFUSED|ECONNRESET/i.test(detail)))
    return configMessage(
      "Could not reach Groq. Check your internet connection (or GROQ_BASE_URL).",
      "Could not reach the AI service. Please try again shortly.",
    );
  if (isProduction()) {
    console.error("[ai] Unexpected provider error:", status, code, detail);
    return "The AI request failed. Please try again.";
  }
  return detail || "AI request failed";
};
