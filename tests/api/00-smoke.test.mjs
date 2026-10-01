/** Smoke test: the isolated API is up and talking to the test database. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { call } from "../helpers/api.mjs";

test("health endpoint responds", async () => {
  const res = await call("GET", "/api/health");
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { status: "ok" });
});
