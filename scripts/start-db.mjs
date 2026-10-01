/**
 * Starts the local MongoDB container used for development (`npm run dev` calls this).
 *
 * - Container already running  → nothing to do
 * - Container exists, stopped  → start it
 * - No container yet           → create it (data persists in a named volume)
 * - Docker not available       → print a hint and continue, e.g. when
 *                                MONGODB_URI points at MongoDB Atlas instead
 */
import { execSync } from "child_process";

const CONTAINER = "resume-mongo";
const VOLUME = "resume-mongo-data";

const run = (cmd) => execSync(cmd, { stdio: ["ignore", "pipe", "pipe"] }).toString().trim();

try {
  run("docker info --format {{.ServerVersion}}");
} catch {
  console.warn(
    "[db] Docker is not running — skipping local MongoDB.\n" +
      "     Start Docker Desktop, or set MONGODB_URI in server/.env to a MongoDB Atlas database.",
  );
  process.exit(0);
}

const state = (() => {
  try {
    return run(`docker inspect -f {{.State.Running}} ${CONTAINER}`);
  } catch {
    return "missing";
  }
})();

if (state === "true") {
  console.log(`[db] MongoDB container "${CONTAINER}" is running`);
} else if (state === "false") {
  run(`docker start ${CONTAINER}`);
  console.log(`[db] Started MongoDB container "${CONTAINER}"`);
} else {
  run(`docker run -d --name ${CONTAINER} -p 27017:27017 -v ${VOLUME}:/data/db --restart unless-stopped mongo:7`);
  console.log(`[db] Created MongoDB container "${CONTAINER}" on port 27017`);
}
