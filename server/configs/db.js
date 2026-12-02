/**
 * MongoDB connection.
 *
 * The connection is created once and reused. That matters on Vercel, where the
 * same function instance handles many requests: reconnecting on every request
 * would be slow and exhaust the database's connection limit.
 *
 * Env:
 *   MONGODB_URI  – connection string (local, Docker or Atlas)
 *   MONGODB_DB   – database name (optional, defaults to "Scriptorium")
 *   DNS_SERVERS  – optional, comma-separated fallback DNS for Atlas links
 *                  (default "8.8.8.8,1.1.1.1"; see ensureSrvLookup)
 */
import dns from "dns";
import mongoose from "mongoose";

let connectionPromise = null;

// Atlas "mongodb+srv://" links need DNS SRV/TXT lookups. Some networks and
// security tools run a local DNS proxy that refuses those (error
// "querySrv ECONNREFUSED"), even though normal browsing works. If that
// happens, switch Node's lookups to public DNS before connecting.
const REFUSED = new Set(["ECONNREFUSED", "EREFUSED", "ETIMEOUT", "ESERVFAIL"]);

const ensureSrvLookup = async (uri) => {
  if (!uri.startsWith("mongodb+srv://")) return;
  const host = uri.replace(/^mongodb\+srv:\/\/([^@/]*@)?/, "").split(/[/?]/)[0];
  try {
    await dns.promises.resolveSrv(`_mongodb._tcp.${host}`);
  } catch (error) {
    if (!REFUSED.has(error.code)) return; // e.g. ENOTFOUND = mistyped link; let the driver report it
    const servers = (process.env.DNS_SERVERS || "8.8.8.8,1.1.1.1").split(",").map((s) => s.trim());
    dns.setServers(servers);
    dns.promises.setServers(servers);
    console.warn(`[db] Local DNS refused the Atlas lookup (${error.code}); using ${servers.join(", ")} instead`);
  }
};

const connectDb = async () => {
  if (mongoose.connection.readyState === 1) return mongoose.connection;

  if (!connectionPromise) {
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new Error("MONGODB_URI environment variable is not set");

    // `dbName` works with any URI shape, including Atlas URIs with query strings.
    connectionPromise = ensureSrvLookup(uri)
      .then(() =>
        mongoose.connect(uri, {
          dbName: process.env.MONGODB_DB || "Scriptorium",
          // A small pool per (serverless) instance keeps the total number of
          // connections within the database's limit.
          maxPoolSize: 10,
          // Give up on an unreachable database after 10 s (well inside Vercel's
          // 60 s limit) so the user gets a clear 503 instead of a platform timeout.
          serverSelectionTimeoutMS: 10_000,
        }),
      )
      .then((m) => {
        console.log(`Database connected (${m.connection.name})`);
        return m.connection;
      })
      .catch((error) => {
        connectionPromise = null; // allow a retry on the next request
        throw error;
      });
  }

  return connectionPromise;
};

export default connectDb;
