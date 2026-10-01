/**
 * Shared assertions for the black-box API suite.
 */
import assert from "node:assert/strict";

/** The response is JSON (not Express's default HTML error page). */
export const assertJson = (res, label = "response") => {
  const type = res.headers.get("content-type") || "";
  assert.match(type, /application\/json/, `${label} should be JSON, got "${type}": ${res.text.slice(0, 200)}`);
  assert.ok(res.body !== undefined, `${label} body should parse as JSON: ${res.text.slice(0, 200)}`);
};

/** The error message does not leak framework / database internals. */
export const assertCleanMessage = (res, label = "response") => {
  const msg = String(res.body?.message ?? res.text);
  for (const leak of [
    /Cast to ObjectId failed/i,
    /Cast to \w+ failed/i,
    /E11000/,
    /Cannot destructure/i,
    /is not a function/i,
    /Cannot read propert/i,
    /Illegal arguments/i,
    /validation failed/i,
    /at \S+ \(.*:\d+:\d+\)/, // stack frame
  ]) {
    assert.doesNotMatch(msg, leak, `${label} message leaks internals: ${msg.slice(0, 300)}`);
  }
};

/** Recursively check that no key named `key` appears anywhere in a value. */
export const findKey = (value, key, path = "$") => {
  if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      if (k === key) return `${path}.${k}`;
      const found = findKey(v, key, `${path}.${k}`);
      if (found) return found;
    }
  }
  return null;
};

/** Poll-free "contains a bcrypt hash anywhere" check. */
export const containsBcryptHash = (text) => /\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}/.test(text);
