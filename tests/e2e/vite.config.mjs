/**
 * Vite config for end-to-end tests: the normal client config, but on port 5174,
 * proxying /api to the isolated test API on 3100, with its own cache and no
 * .env files loaded.
 */
import path from "path";
import { fileURLToPath } from "url";
import { mergeConfig } from "vite";
import baseConfig from "../../client/vite.config.js";

const here = path.dirname(fileURLToPath(import.meta.url));

export default mergeConfig(baseConfig, {
  root: path.resolve(here, "../../client"),
  envDir: here, // contains no .env files
  cacheDir: path.resolve(here, "../../node_modules/.vite-e2e"),
  logLevel: process.env.TEST_VERBOSE ? "info" : "warn", // TEST_VERBOSE=1 shows dev-server messages
  server: {
    port: Number(process.env.TEST_WEB_PORT) || 5174,
    strictPort: true,
    proxy: { "/api": `http://localhost:${process.env.TEST_API_PORT || 3100}` },
  },
});
