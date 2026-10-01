/**
 * Helpers for black-box API tests: HTTP calls, test users, direct DB access
 * and token forging (with the test-only JWT secret).
 */
import jwt from "jsonwebtoken";
import { MongoClient, ObjectId } from "mongodb";

export const API = process.env.API_URL || "http://localhost:3100";

let counter = 0;
/** Unique suffix so tests never collide. */
export const uid = () => `${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/**
 * Call the API. Returns { status, body, text, headers }.
 * options: { token, body (JSON), form (FormData), headers, raw (string body) }
 */
export const call = async (method, path, options = {}) => {
  const headers = { ...(options.headers || {}) };
  if (options.token) headers.Authorization = options.token;

  let body;
  if (options.form) body = options.form;
  else if (options.raw !== undefined) body = options.raw;
  else if (options.body !== undefined) {
    headers["Content-Type"] ??= "application/json";
    body = JSON.stringify(options.body);
  }

  const res = await fetch(API + path, { method, headers, body });
  const text = await res.text();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = undefined;
  }
  return { status: res.status, body: parsed, text, headers: res.headers };
};

/** Register a fresh user. Returns { token, user, email, password, name }. */
export const newUser = async (overrides = {}) => {
  const id = uid();
  const data = { name: `Test User ${id}`, email: `user.${id}@example.test`, password: "Passw0rd!", ...overrides };
  const res = await call("POST", "/api/users/register", { body: data });
  if (res.status !== 201) throw new Error(`newUser failed: ${res.status} ${res.text}`);
  return { ...data, token: res.body.token, user: res.body.user };
};

/** Create a resume for a user and optionally fill it. Returns the resume document. */
export const newResume = async (token, title = `Resume ${uid()}`, content) => {
  const created = await call("POST", "/api/resumes/create", { token, body: { title } });
  if (created.status !== 201) throw new Error(`newResume failed: ${created.status} ${created.text}`);
  if (!content) return created.body.resume;
  const updated = await call("PUT", "/api/resumes/update", {
    token,
    body: { resumeId: created.body.resume._id, resumeData: content },
  });
  if (updated.status !== 200) throw new Error(`fill resume failed: ${updated.status} ${updated.text}`);
  return updated.body.resume;
};

export const newFolder = async (token, name = `Folder ${uid()}`, color) => {
  const res = await call("POST", "/api/folders", { token, body: { name, color } });
  if (res.status !== 201) throw new Error(`newFolder failed: ${res.status} ${res.text}`);
  return res.body.folder;
};

/** Sign a token with the test secret (for expiry / forgery tests). */
export const signToken = (payload, options = { expiresIn: "7d" }, secret = process.env.JWT_SECRET) =>
  jwt.sign(payload, secret, options);

let client;
/** Direct access to the isolated test database. */
export const db = async () => {
  client ??= await MongoClient.connect(process.env.MONGO_URI || "mongodb://localhost:27017");
  return client.db(process.env.MONGO_DB || "Scriptorium_test");
};
export const closeDb = async () => {
  await client?.close();
  client = undefined;
};

export const oid = (id) => new ObjectId(id);

/** A realistic, fully populated resume used across tests. */
export const FULL_RESUME = {
  professional_summary: "Engineer with 5 years of experience building web platforms.",
  skills: ["JavaScript", "React", "Node.js", "MongoDB"],
  template: "modern",
  accent_color: "#1e3a8a",
  font_family: "merriweather",
  personal_info: {
    full_name: "Priya Sharma",
    profession: "Software Engineer",
    email: "priya@example.test",
    phone: "+91 98765 43210",
    location: "Chandigarh, India",
    linkedin: "linkedin.com/in/priya",
    github: "github.com/priya",
    website: "https://priya.dev",
  },
  experience: [
    { company: "Acme", position: "Engineer", start_date: "2022-01", end_date: "", is_current: true, description: "Built things.\nShipped features." },
    { company: "Globex", position: "Intern", start_date: "2021-05", end_date: "2021-08", is_current: false, description: "Fixed bugs." },
  ],
  project: [{ name: "Campus Eats", type: "University", description: "Food ordering app.", link: "https://example.test/eats" }],
  education: [{ institution: "Chitkara University", degree: "B.E.", field: "Computer Science", graduation_date: "2027-06", gpa: "9.1" }],
  certification: [{ certificate_name: "AWS Cloud Practitioner", issuer: "Amazon", issue_date: "2025-03", credential_url: "https://example.test/cert", description: "" }],
};
