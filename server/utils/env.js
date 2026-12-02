/**
 * Environment helpers shared by the configs and controllers.
 */

/**
 * True when the API runs in production (NODE_ENV=production, or Vercel's
 * production deployment). Evaluated on every call so tests can switch it.
 *
 * In production, messages that name server settings (API keys, environment
 * variables, …) are logged on the server instead of being sent to end users.
 */
export const isProduction = () =>
  process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";

/**
 * The message to show the user for a server configuration problem: the
 * developer-facing `detail` outside production, `publicMessage` in production
 * (where `detail` is only written to the server log).
 */
export const configMessage = (detail, publicMessage) => {
  if (!isProduction()) return detail;
  console.error(`[config] ${detail}`);
  return publicMessage;
};
