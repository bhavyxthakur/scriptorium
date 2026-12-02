# Scriptorium — Complete Project Guide

This guide explains the whole project in plain language: what it does, how every part works, why
each technology was chosen, and how to answer the questions examiners usually ask. Read it top to
bottom once, then use the **Viva questions** section at the end for revision.

---

## Contents

1. [The project in one minute](#1-the-project-in-one-minute)
2. [How to demo it](#2-how-to-demo-it)
3. [The big picture (architecture)](#3-the-big-picture-architecture)
4. [Technology choices — and why](#4-technology-choices--and-why)
5. [Folder structure walkthrough](#5-folder-structure-walkthrough)
6. [The data model](#6-the-data-model)
7. [How each feature works, step by step](#7-how-each-feature-works-step-by-step)
8. [Security — what protects the app](#8-security--what-protects-the-app)
9. [Running, building and deploying](#9-running-building-and-deploying)
10. [Testing](#10-testing)
11. [Limitations and future work](#11-limitations-and-future-work)
12. [Glossary](#12-glossary)
13. [Viva questions and model answers](#13-viva-questions-and-model-answers)

---

## 1. The project in one minute

**Scriptorium is a web application that helps people create better resumes and keep them organised.**

It has four main features:

| # | Feature | In one sentence |
| --- | --- | --- |
| 1 | **Resume Builder** | A step-by-step editor with a live preview; you can also upload an old PDF resume and the AI converts it into editable data. |
| 2 | **AI Enhancer** (flagship) | The AI reviews the resume like a recruiter: gives a score, compares it with a job description, lists missing keywords and suggests better wording you can accept or reject. |
| 3 | **Custom Templates** | 12 layouts (including a fresher-focused one), 12 colours + any custom colour, 16 fonts — change the look instantly without retyping. |
| 4 | **Organised Workspace** | Folders, drag-and-drop, duplicates for tailored versions, search, sort, grid and list views. |

**The problem it solves:** students and job seekers usually keep many resume files
(`resume_final_v3.pdf`…), don't know what recruiters look for, and waste time re-formatting in
Word. Scriptorium keeps every version in one place, gives instant expert-style feedback, and
separates *content* from *design* so the look can change with one click.

**Type of application:** a *full-stack web application* — a React **frontend** (what runs in the
browser) talks to an Express **backend API** (what runs on the server), which stores data in a
**MongoDB** database and calls an **AI model** for the smart features.

---

## 2. How to demo it

A smooth 5-minute demo that shows every feature:

1. **Landing page** → point out the animated headline, the three-step *How it works* section and the four features.
2. **Sign up** (top-right, or the hero button) → the `/signup` page; you land in your empty workspace.
3. **Create a resume** → fill Personal info; show the **live preview** updating as you type and the
   *"Unsaved changes"* indicator. Press **Ctrl + S**.
4. Add an **experience** entry, tick *"I currently work here"* (end date disables), add **skills** as a
   comma-separated list.
5. Click **Design** → switch template, colour and font — the preview changes instantly.
6. Click **Enhance with AI** → paste a job description → **Analyse** → show the score rings,
   section scores, missing keywords (click one to add it to skills), accept a rewrite, **Save to resume**.
   *(Needs an AI key.)*
7. Click **Private → Public**, open the **public link** in a private browser window.
8. Click **PDF** → the print dialog shows only the resume.
9. Back in the **Workspace**: create a folder, **drag** the resume onto it, **duplicate** it, switch
   to **list view**, search.

---

## 3. The big picture (architecture)

```
 ┌───────────────────────────── Browser ─────────────────────────────┐
 │  React single-page app (client/)                                  │
 │  pages → components → templates        Redux (who is logged in)   │
 │        │ axios: /api/...  + Authorization: <JWT token>            │
 └────────┼──────────────────────────────────────────────────────────┘
          │  development: Vite dev server forwards /api → localhost:3000
          │  production:  Vercel routes /api/* → serverless function
          ▼
 ┌──────────────────────── Express API (server/) ────────────────────┐
 │  app.js: CORS → JSON parser → DB-connection check → routes        │
 │  routes → protect (JWT check) → controllers → Mongoose models     │
 └───────┬──────────────────────────┬───────────────────────┬────────┘
         ▼                          ▼                       ▼
   MongoDB database          Groq (LLM API,            ImageKit (profile
   users, resumes, folders   Llama models)             photo storage)
```

**Key ideas to be able to explain:**

- **Client–server model.** The browser never talks to the database directly. It sends HTTP requests
  to the API; the API checks who you are, validates the request, and reads or writes the database.
- **REST API.** Each URL represents a resource (`/api/resumes`, `/api/folders`) and the HTTP method
  says what to do (`GET` read, `POST` create, `PUT` update, `DELETE` remove).
- **Single-page application (SPA).** The browser loads the app once; after that, moving between
  pages is handled by React Router in the browser, and only data (JSON) travels over the network.
- **Same origin in dev and production.** The frontend always calls relative URLs like `/api/users/login`.
  In development, Vite forwards them to the Express server; in production, Vercel does. So there's
  no hard-coded server address anywhere in the frontend.
- **Stateless authentication.** After login the server gives the browser a signed **JWT token**. The
  browser sends it with every request; the server verifies the signature — no server-side session storage needed.

---

## 4. Technology choices — and why

| Technology | What it is | Why it was chosen |
| --- | --- | --- |
| **React 19** | UI library that builds the page from components | Components are reusable (e.g. one `ResumePreview` used in builder and public page); state changes re-render the preview instantly |
| **Vite 7** | Development server and build tool | Very fast start-up and hot reload; produces an optimised production bundle; built-in proxy for `/api` |
| **Tailwind CSS 4** | Utility-first CSS framework | Styling stays next to the markup; design tokens (colours, fonts) are defined once in `index.css` |
| **shadcn/ui pattern** | Copy-in React components built on Tailwind | The landing hero and `Button` follow shadcn's structure (`components/ui`, the `@/` import alias, `cn()` in `lib/utils.js`); their colour tokens are mapped onto the app's palette so everything matches |
| **Framer Motion** | Animation library for React | Animates the rotating word in the hero headline; respects the visitor's "reduce motion" setting |
| **Redux Toolkit** | Global state management | Stores the logged-in user so any component (navbar, workspace, layout) can read it |
| **React Router 7** | Client-side routing | Maps URLs (`/app/builder/:id`) to pages without full page reloads |
| **axios** | HTTP client | Interceptors automatically attach the login token to every request |
| **Node.js + Express 5** | JavaScript server and web framework | Same language on client and server; minimal, well-known; middleware model fits auth checks |
| **MongoDB + Mongoose** | Document database + modelling library | A resume is naturally a *document* with nested lists (experiences, projects) — it maps directly to one MongoDB document without complex joins; Mongoose adds schemas and validation |
| **JWT (jsonwebtoken)** | Signed tokens for login | Stateless and simple; works the same on a single server and on serverless functions |
| **bcrypt** | Password hashing | Slow-by-design hashing with a salt, the industry standard for storing passwords |
| **Multer** | Handles file uploads (multipart forms) | Receives the profile photo before it's sent to ImageKit |
| **ImageKit** | Image hosting/CDN | Stores photos and can crop to the face and remove the background automatically |
| **Groq + groq-sdk** | Fast hosted large language models (e.g. Llama 3.3 70B) | Very fast responses, a generous free tier, JSON mode, and an official SDK; the app picks an available model automatically |
| **react-pdftotext** | Extracts text from PDFs in the browser | The PDF never has to be uploaded — only its text is sent to the AI |
| **Playwright** | Browser automation | End-to-end tests click through the real app in Edge/Chrome |
| **Vercel** | Hosting platform | Hosts the static frontend and runs the API as serverless functions from one repository |

---

## 5. Folder structure walkthrough

```
api/index.js                 Vercel's entry point: just exports the Express app
client/                      FRONTEND
  index.html                 the single HTML page; loads fonts and main.jsx
  vite.config.js             dev server + the /api proxy
  src/
    main.jsx                 starts React, wraps the app in Router + Redux
    App.jsx                  checks for a saved login, defines the routes
    index.css                design tokens (colours/fonts) + shared classes + print rules
    app/                     Redux store and auth slice (current user)
    lib/utils.js             cn(): merges Tailwind class names (shadcn convention)
    configs/
      api.js                 axios client that adds the token automatically
      design.js              registry of templates, fonts, accent colours
      resume.js              normalizeResume() fills missing sections; formatMonth() formats dates
      links.js               toHref() / displayLink(): safe links for the templates
      brand.js, sampleResume.js
    pages/                   one file per screen
      Home, AuthPage (/login, /signup), Login (the form), AppLayout (login gate + navbar),
      Workspace, ResumeBuilder, Enhancer, PublicResume
    components/
      ui/button.jsx,         shadcn-style Button and the animated landing hero
        animated-hero.jsx
      builder/               DesignPanel, shared form parts, forms/ (one per section)
      workspace/             FolderSidebar, ResumeItems (card/row), modals
      resume/                ResumePreview (printable), ScaledResume (thumbnails)
      home/                  landing-page sections (nav, product preview, how it works, features, …)
      layout/Navbar, ui/     small reusable pieces (Modal, Menu, Loader, Logo, ScoreRing)
    templates/               12 resume layouts; each receives (data, accentColor);
                             parts.js has shared helpers (contact line, dates)
    lib/pdf.js               one-click PDF download with clickable links
server/                      BACKEND
  server.js                  local start: loads .env, starts listening on a port
  app.js                     the Express app: middleware + all routes
  configs/                   db.js (MongoDB), ai.js, imageKit.js, multer.js
  middlewares/authMiddleware.js   the "protect" JWT check
  routes/                    URL → controller mapping
  controllers/               the actual logic for users, resumes, folders, AI
  models/                    Mongoose schemas: User, Resume, Folder
  example.env                template of the configuration file
scripts/start-db.mjs         starts the MongoDB Docker container
tests/                       run.mjs (test runner), api/, e2e/, helpers/
package.json                 root scripts (dev, build, start, test, lint) + workspaces
vercel.json                  build settings and URL rewrites for Vercel
```

**Server request flow, in order:** `route` (which URL?) → `protect` middleware (who is it?) →
`controller` (what should happen?) → `model` (read/write MongoDB) → JSON response.

---

## 6. The data model

MongoDB stores three **collections** (like tables):

**`users`**
| Field | Meaning |
| --- | --- |
| `name`, `email` | Email is unique and always stored lowercase |
| `password` | **bcrypt hash**, never the real password |
| `tokenVersion` | Number (starts at 0) written into every log-in token; changing the password increases it, so all older tokens stop working. Never sent to the browser |

**`resumes`** — one document per resume
| Field | Meaning |
| --- | --- |
| `userId` | Owner (reference to a user). Every query filters by this. |
| `title` | Name shown in the workspace |
| `folderId` | Folder it's filed in, or `null` (Unfiled) |
| `public` | `true` = anyone with the link can view it |
| `resume_type` | `standard` or `fresher` — changes the builder's step order and wording, the summary heading ("Career Objective") and the AI prompts |
| `template`, `accent_color`, `font_family` | The design choices |
| `personal_info` | name, profession, email, phone, location, LinkedIn, GitHub, website, photo URL |
| `professional_summary` | text |
| `experience[]` | company, position, start/end date, is_current, description |
| `education[]`, `project[]`, `certification[]`, `skills[]` | the other sections |
| `links[]` | extra labelled hyperlinks (portfolio, LeetCode, …) shown with the contact details — max 20 |
| `achievements[]` | awards, hackathons, activities — one line each, max 50 |
| `createdAt`, `updatedAt` | added automatically (timestamps). `updatedAt` is the "last edited" time: moving a resume between folders (or deleting its folder) does not change it. The editor also uses it to detect saves from another tab (see 7.2) |

Index: `{ userId, updatedAt: -1 }`, which serves the workspace list (a user's resumes, newest first).

**`folders`** — `userId`, `name` (max 60 characters), `color`. Index: `{ userId, name }`.

**Why embed sections inside the resume instead of separate collections?** A resume is always read
and saved as a whole, so one document means one read and one write, and no joins. This is the
typical "embed what you read together" rule of document databases.

---

## 7. How each feature works, step by step

### 7.1 Sign up and log in
1. The account screen lives at **`/login`** and **`/signup`** (a *Log in | Sign up* switcher changes
   between them and keeps what you typed). It sends `POST /api/users/register` (or `/login`) with
   name, email and password. Visitors who are already logged in are sent straight to `/app`.
2. The server **normalises the email** (trims spaces, lowercases) so `Bhavya@X.com` and
   `bhavya@x.com` are the same account.
3. On register it checks the email isn't taken and the password is at least 6 characters, then
   **hashes the password with bcrypt** (10 salt rounds) and saves the user.
4. On login it finds the user and compares the password with the stored hash
   (`bcrypt.compare`). Wrong email and wrong password give the **same** message, so attackers can't
   discover which emails are registered. For an unknown email it still runs a bcrypt comparison
   (against a dummy hash), so the response **time** doesn't give it away either.
5. The server creates a **JWT** containing the user's id and `tokenVersion`, signed with `JWT_SECRET`,
   valid 7 days.
6. The browser stores the token in `localStorage`; the axios interceptor attaches it to every request.
7. On every page load, `App.jsx` calls `GET /api/users/data` with the saved token to restore the session.
8. Protected routes use the **`protect` middleware**: it verifies the token's signature and expiry,
   checks the user still exists and that the token's `tokenVersion` matches the user's (tokens from
   before versions existed count as 0), and puts `req.userId` on the request. Invalid → `401 Unauthorized`.

### 7.1b Account settings (API)
All three need the login token and answer errors as `{ message }`:
- **`PUT /api/users/me`** `{ name }` → `{ user }` (same shape as `GET /api/users/data`). The name is
  trimmed and must be 1–80 characters.
- **`PUT /api/users/password`** `{ currentPassword, newPassword }` → `{ message: "Password updated", token }`.
  `400` if the new password is under 6 or over 72 characters, `401` "Current password is incorrect".
  The user's `tokenVersion` is increased, which **signs out every other device**; the fresh `token`
  keeps this browser signed in.
- **`DELETE /api/users/me`** `{ password }` → `{ message: "Account deleted" }`; `401` if the password is
  wrong. Deletes the user's resumes, folders and then the account.

Failed password checks on the last two are rate limited per user (10 per 15 minutes), like log-in.

### 7.2 The Resume Builder
- The page loads the resume (`GET /api/resumes/get/:id`) into React state.
- Eight section forms edit different parts of that one state object. Every keystroke updates the
  state, so the **live preview** (the selected template component) re-renders immediately.
- **Unsaved-change tracking:** after each save the page remembers a JSON "snapshot" of the resume.
  If the current state's JSON differs from the snapshot, it shows *"Unsaved changes"*, enables Save,
  and registers a `beforeunload` warning so closing the tab asks for confirmation.
- **Saving** (`PUT /api/resumes/update`) sends the data as `FormData`; if a new photo was chosen it
  is attached as a file, sent through Multer and uploaded to ImageKit, and its URL stored. The server
  saves the text first and the photo second: if the photo upload fails, the text is kept and the
  `200` response carries a `warning` explaining that only the photo failed.
- **Two tabs, one resume:** `GET /api/resumes/get/:id` and every save return the resume's `updatedAt`.
  A save may send it back as `expectedUpdatedAt` (JSON field, or a form field next to `resumeData`).
  If the stored resume changed since, nothing is written and the server answers `409` *"This resume
  was changed in another tab or window. Reload to get the latest version."* — so one tab can't
  silently overwrite the other. The check and the write are a single database operation. Saves
  without `expectedUpdatedAt` always apply (older clients keep working).
- **Ctrl + S** is captured with a keyboard listener and calls the same save function.

### 7.3 Importing an existing PDF
1. In the Workspace, **Upload PDF** reads the file **in the browser** with `react-pdftotext`. That
   library (pdf.js, ~400 kB) is only downloaded when someone actually uploads. The workspace, editor,
   Enhancer and share pages are also loaded on demand (route-level code splitting in `App.jsx`), so the
   first visit downloads 681 kB of JavaScript (209 kB compressed) instead of 1,129 kB (342 kB).
   A scanned PDF with no text gets a clear message instead of an empty import.
2. Only the extracted **text** is sent to `POST /api/ai/upload-resume`.
3. The server asks the AI to return the resume as **JSON in a fixed structure** (JSON mode), showing
   the model a plain example object of the expected shape.
4. The reply is parsed defensively (code fences and extra text are stripped). If Groq itself rejects
   the output as invalid JSON (`json_validate_failed`), the text it attaches (`failed_generation`) is
   parsed too before giving up with *"The AI couldn't produce a valid result. Please try again."*
5. The data is coerced leniently: a description given as a list of bullets becomes one line per
   bullet, grouped skills (`{ "Languages": [...] }`) are flattened into one list, and junk values
   (objects where text belongs, unreadable dates, empty entries) are dropped rather than failing the
   whole import. Only content sections are kept, and they pass the same sanitiser as a normal save.
6. The new resume is created **with its content in one write**, so a failure can never leave an empty
   "Imported Resume" behind. The builder opens it for editing.

### 7.4 The AI Enhancer (flagship)
1. `POST /api/ai/analyze` with the resume id and, optionally, a job description.
2. The server loads the resume **from the database** (not from the browser — so it can't be faked)
   and builds a prompt asking the model to act as a senior recruiter and reply in JSON: score,
   verdict, strengths, weaknesses, missing keywords, section scores and rewrites.
3. **Sanitisation** — the model's answer is never trusted:
   - numbers are clamped to 0–100, types are coerced, lists are capped (5 strengths, 12 keywords…)
   - unknown sections are dropped, rewrite targets must point at an entry that really exists
   - each rewrite's "original" text is taken from the database, not from the AI's copy
4. The Enhancer page shows the result. Accepting a rewrite doesn't save immediately — the page keeps
   a **working copy** (original + accepted changes + added keywords) shown in the live preview, counts
   pending changes, and saves them together with **Save to resume**.
5. Errors from the provider are translated into clear messages (invalid key, model not available,
   access denied, rate limit).

### 7.4b Fresher / student resumes
1. **New resume** in the Workspace asks for the type: *Experienced professional* or *Fresher / student*.
2. A fresher resume is created with `resume_type: "fresher"` and starts on the **Graduate** template,
   which puts the career objective, education and projects first.
3. In the builder, the steps are reordered — Personal, **Objective**, Education, Projects, Skills,
   **Internships**, Certifications, Achievements — and the forms use fresher wording and examples
   ("No internships yet? That's fine for a fresher"). A switch at the top changes the type at any time.
4. Every template shows "Career Objective" instead of "Professional Summary" for a fresher.
5. The AI knows too: *Enhance* writes a career objective, and the analysis judges education,
   projects and achievements instead of penalising little work experience.

### 7.4c Hyperlinks
- LinkedIn, GitHub and the website are shown as **clickable names** ("LinkedIn · GitHub · Website")
  instead of long addresses; the address is behind the link. Links have a fine underline
  (`.resume-doc a[href]` in `index.css`) so they look clickable on screen and in the PDF.
- Under the personal details, **Links** lets the user add any number of labelled links (up to 20),
  with one-click suggestions (Portfolio, LeetCode, HackerRank, Kaggle, Behance…).
- Every template shows them with the contact details; they are clickable on the public page and in
  the downloaded PDF.
- Safety: the form flags a link that can't be used, the server drops unsafe ones (`javascript:`,
  `data:` and disguised variants), and the templates render every link through `toHref()`.

### 7.5 Templates, colours and fonts
- `configs/design.js` is a **registry**: a list of templates (id, name, component), fonts (id, CSS
  font stack) and colours. Adding a template means adding one entry.
- Each template is a React component that receives the resume data and the accent colour.
- The font is applied once on the resume's outer element (`font-family`); every child inherits it.
- **Thumbnails** (`ScaledResume`) render the real template at letter-page width (816 px = 8.5 in at
  96 dpi) and shrink it with a CSS `transform: scale(containerWidth / 816)`. A `ResizeObserver`
  recalculates when the container size changes.

### 7.6 PDF export — two options
**Download PDF (one click)** — `lib/pdf.js`:
1. The resume is copied off-screen at its true page width (816 px = 8.5 in), so it looks the same on
   any screen.
2. `html2canvas-pro` draws it onto a canvas at 2× resolution.
3. The canvas is cut into US Letter pages. The cut is placed **between lines of text** (it measures
   every line with the browser's Range API and finds a gap), and pages after the first get a top margin.
4. `jsPDF` builds the file, and every link in the resume becomes a **clickable link** at the same
   position on its page. The file is named after the person, e.g. `Priya_Sharma_Resume.pdf`.
5. Both libraries (~600 kB) load only when someone downloads.

**Print** (printer icon) calls `window.print()`. Print-only CSS in `index.css` hides everything except
`#resume-preview`. Choosing *Save as PDF* there gives a **text-based** PDF whose text can be selected
and read by applicant-tracking systems; the one-click download is an image of each page.

### 7.7 The Workspace
- Loads resumes and folders in parallel (`Promise.all`).
- **Counts** per folder are computed in the browser from the resume list.
- **Search** matches titles and professions; **sort** by last edited, newest or title.
- **Drag and drop** uses the browser's native HTML5 drag events: a card puts its resume id into
  `dataTransfer`; a folder row accepts the drop and calls the update API with the new `folderId`.
  A move like this does not change the resume's "last edited" time.
- **Duplicate** (`POST /api/resumes/duplicate/:id`) copies all content into a new private resume.
- Deleting a folder moves its resumes to Unfiled instead of deleting them (resumes are unfiled first,
  then the folder is deleted, so a failure halfway never leaves resumes pointing at a missing folder).
- The grid/list choice is remembered in `localStorage`.

### 7.8 Public sharing
- The **Private/Public** button flips the resume's `public` flag.
- `/view/:id` is a public page that calls `GET /api/resumes/public/:id`, which only returns the
  resume if `public` is `true`. Making it private again makes the link show "Resume not found".

---

## 8. Security — what protects the app

| Threat | Protection |
| --- | --- |
| Stolen database reveals passwords | Passwords are bcrypt-hashed with a salt; hashes are never sent to the browser |
| Pretending to be another user | JWT signed with a server-only secret; tampered or expired tokens are rejected |
| A stolen session after a password change | Tokens carry a `tokenVersion`; changing the password increases it, so every other device's token stops working |
| Reading/editing someone else's resume | Every query includes `userId: req.userId`, so other users' documents simply aren't found (404) |
| Changing a resume's owner through the update body | Updates are rebuilt from an **allow-list** of fields with type checks; MongoDB operators like `$set` / `$unset` are rejected, so `userId` can never be changed |
| Password guessing / spam | **Rate limits**: 10 failed sign-ins per email per 15 min, 10 failed password checks per user per 15 min (password change, account deletion), 20 sign-ups per IP per hour, 30 AI calls per user per 10 min |
| Huge or malicious uploads | Photos must be JPEG/PNG/WebP, max 4 MB (Vercel rejects requests over 4.5 MB), kept in memory (never written to disk) |
| Error messages revealing internals | A central error handler returns clean JSON messages; stack traces and database errors are only logged |
| A deleted account's token | The middleware checks the user still exists on every request |
| Filing into someone else's folder | Folder ownership is checked before a move |
| Discovering registered emails | Login gives the same error for unknown email and wrong password, and takes the same time (a dummy bcrypt check runs for unknown emails) |
| Malicious / malformed AI output | Strict parsing, clamping, type checks and database cross-checks; imported resumes pass the same sanitiser as normal saves |
| Script injection (XSS) in resume text | React escapes all text it renders, so typed HTML shows as text |
| Script links in a shared resume | Filtered twice: the server keeps only `http`, `https`, `mailto` and `tel` links, and every template renders links through `toHref()` (`configs/links.js`). Both first remove hidden characters, because browsers ignore tabs and control characters inside a scheme — `java	script:` would otherwise still run |
| Extremely deep JSON crashing a request | The operator check walks data with a loop instead of recursion, so even 100,000 nested levels give a clean 400 |
| Browsers guessing content types, or framing the site | Security headers on every response: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, a strict `Referrer-Policy` (in `app.js` and `vercel.json`) |
| Leaking secrets | `.env` is git-ignored; `example.env` holds placeholders; tests use their own dummy secrets |
| Surprise failures when a key is missing | AI/ImageKit clients are created lazily. Outside production the message says what to set (e.g. `GROQ_API_KEY`); in production users see "AI features / Photo uploads are temporarily unavailable" and the detail is logged on the server (`utils/env.js`) |
| Database outages | Connections time out after 10 s and any "can't reach the database" error becomes a `503` *"Database unavailable. Please try again shortly."* instead of a generic 500 |

---

## 9. Running, building and deploying

**Local development — one command:** `npm run dev`
1. `scripts/start-db.mjs` makes sure the MongoDB Docker container is running.
2. `concurrently` starts the API (`nodemon server.js`, auto-restarts on changes) and the web app
   (`vite`) side by side in one terminal, with coloured `[api]` / `[web]` prefixes.

**npm workspaces:** the root `package.json` lists `client` and `server` as workspaces, so a single
`npm install` installs both and shares one `node_modules` and one lockfile.

**Production build:** `npm run build` makes an optimised bundle in `client/dist`. `npm start`
serves that bundle *and* the API from one Express server on port 3000.

**Vercel deployment:**
- `vercel.json` builds the client and sends `/api/*` to `api/index.js`, a serverless function that
  exports the same Express app. Everything else returns `index.html` (so React Router handles it).
- On serverless platforms a function instance may handle many requests, so `db.js` **caches the
  database connection** instead of reconnecting on every request (pool of at most 10 connections,
  10-second server-selection timeout).
- The function may run for at most 60 seconds (`maxDuration` in `vercel.json`). On Vercel the Groq
  client therefore makes one attempt of at most 25 seconds (no retries; the one-off model lookup is
  capped at 10 seconds), and a timeout reaches the user as *"The AI took too long to respond. Please
  try again."* (HTTP 504) instead of a platform error.
- The database is **MongoDB Atlas** (cloud); secrets are set as Vercel environment variables.

---

## 10. Testing

`npm test` runs three levels of automated tests:

- **Unit tests (`tests/unit/`)** — call the code's functions directly, with no server: the link
  filter (including 5,000 randomly disguised `javascript:` links), date formatting, the input
  sanitiser, validation helpers, AI error messages, and checks that the landing-page claims
  ("12 templates, 12 colours, 16 typefaces") match the real registry.
- **API tests (`tests/api/`)** — black-box HTTP tests against an **isolated** copy of the API (port
  3100, a separate `Scriptorium_test` database, dummy secrets; the real `.env` is never read):
  registration rules, email normalisation, login errors, forged/expired/`alg: none` tokens, access to
  other users' data, malformed ids, wrong data types, prototype pollution, 100,000-level nested JSON,
  hostile links, uploads, folder rules, rate limits, security headers and concurrency.
- **End-to-end tests (`tests/e2e/`)** — Playwright drives a real Edge browser: the landing page
  (animated headline, reduced motion, mobile menu), Log in / Sign up pages, filling every builder
  section and checking it persists, the design panel, unsaved-change warnings, one-page PDF output,
  PDF import, folders, drag-and-drop, search and sort, public links, all 12 templates rendering
  hostile data planted directly in the database, and phone-width layout.

**Why three levels?** Unit tests check small rules quickly and exhaustively; API tests check the
server's rules and security; end-to-end tests prove the whole system works the way a user experiences it.

**Results:** 382 automated tests (122 unit, 175 API, 85 end-to-end), all passing. Testing happened in two rounds: the first (154 tests)
found 45 real bugs, including a serious flaw where a crafted request could move a resume into another
user's account; the second (harder tests) found 10 more, including disguised script links on shared
resumes. All were fixed. See [TEST_REPORT.md](TEST_REPORT.md) — a great example to discuss in a viva
of *why* testing matters.

**Why isolate?** Tests create and delete lots of data. Running them against a separate database
means they can never damage real accounts, and results are repeatable.

---

## 11. Limitations and future work

Being honest about limits shows understanding — examiners like it.

- **AI features need a provider key** and are subject to that provider's quotas and availability.
- **No email verification or password reset** yet (would need an email service).
- **Rate limits are kept in memory**, so on serverless hosting each instance counts separately; a shared store such as Redis would make them global.
- **Tokens are stored in `localStorage`** — simple, but an HTTP-only cookie would better resist XSS.
- **PDF export uses the browser's print dialog** — the user must choose "Save as PDF"; a server-side
  renderer (e.g. Puppeteer) could generate the file directly.
- Future ideas: cover-letter generation, version history, collaborative review/comments,
  analytics on public-link views, more templates.

*(Bugs found by the automated tests have all been fixed — see [TEST_REPORT.md](TEST_REPORT.md).)*

---

## 12. Glossary

| Term | Plain meaning |
| --- | --- |
| **API** | A set of URLs the frontend calls to get or change data |
| **REST** | A style of API where URLs are resources and HTTP methods are actions |
| **JSON** | Text format for data, e.g. `{"name": "Priya"}` |
| **SPA** | Single-page application — one HTML page, content swapped by JavaScript |
| **Component** | A reusable piece of UI in React (a function that returns markup) |
| **State** | Data a component remembers; changing it re-renders the UI |
| **Redux** | A single shared store for app-wide state (here: the logged-in user) |
| **Middleware** | A function that runs before the route handler (e.g. checking the token) |
| **JWT** | JSON Web Token — a signed "ticket" proving who you are |
| **Hashing / bcrypt** | One-way scrambling of a password; you can check a password against it but not reverse it |
| **Salt** | Random data added before hashing so identical passwords get different hashes |
| **ODM / Mongoose** | Library that maps JavaScript objects to MongoDB documents with schemas |
| **Document database** | Stores records as JSON-like documents that can contain nested lists |
| **CORS** | Browser rule controlling which websites may call an API |
| **Proxy (Vite)** | The dev server forwarding `/api` calls to the backend |
| **Serverless function** | Code run on demand by the host (Vercel) instead of an always-on server |
| **Environment variables** | Configuration and secrets provided outside the code (`.env`, Vercel settings) |
| **Monorepo / workspaces** | One repository containing several packages (client + server) |
| **LLM** | Large language model — the AI that reads and writes text |
| **JSON mode** | Asking the AI to reply only with valid JSON so code can read it |
| **Prompt** | The instructions sent to the AI |
| **ATS** | Applicant Tracking System — software companies use to scan resumes for keywords |
| **E2E test** | End-to-end test — automates a real browser like a user would |
| **Black-box test** | Tests only inputs/outputs of the API, not its internal code |

---

## 13. Viva questions and model answers

**About the project**

1. **What does your project do?**
   It's a full-stack resume platform: build resumes with a live preview or import an old PDF, get an
   AI recruiter-style review with job matching and rewrites, change templates/colours/fonts instantly,
   and organise every version in folders.

2. **What is the flagship feature and what makes it useful?**
   The AI Enhancer. Instead of generic tips, it scores the actual resume, compares it with a specific
   job description, lists missing keywords, and proposes concrete rewrites the user can accept one by one.

3. **Who are the users?** Students, graduates and job seekers who apply to many roles and need tailored versions.

**Architecture**

4. **Explain the architecture.**
   React frontend in the browser → HTTP requests to an Express REST API → MongoDB for storage, plus an
   AI provider and ImageKit. In development Vite proxies `/api` to Express; in production Vercel
   routes `/api` to a serverless function running the same Express app.

5. **Why separate frontend and backend?**
   Security (the database and secrets are only reachable by the server), clear responsibilities, and
   the frontend can be served as fast static files.

6. **What is a REST API? Give an example from your project.**
   Resources addressed by URLs and manipulated with HTTP verbs, e.g. `DELETE /api/resumes/delete/:id`
   deletes a resume, `GET /api/folders` lists folders.

7. **How does the same code run locally and on Vercel?**
   `app.js` builds the Express app without starting a server. `server.js` imports it and calls
   `listen` for local use; `api/index.js` simply exports it for Vercel's serverless runtime.

8. **What are npm workspaces and why use them?**
   They let one repository hold the client and server packages with a shared install and lockfile, and
   let root scripts like `npm run dev` start both.

**Database**

9. **Why MongoDB instead of MySQL?**
   A resume is a nested document (lists of experiences, projects…). MongoDB stores it as one document,
   so reading or saving a resume is a single operation with no joins, and the schema can evolve easily.

10. **How are resumes linked to users?** Each resume stores the owner's `userId`; every query filters by it.

11. **What is Mongoose?** An ODM that defines schemas (fields, types, defaults) and gives model methods like `find` and `create`.

12. **Why cache the database connection?** Serverless functions can be reused for many requests;
    reconnecting each time is slow and can exhaust the database's connection limit.

**Authentication & security**

13. **How does login work?**
    The server finds the user by normalised email, compares the password with the bcrypt hash, and returns
    a signed JWT. The browser stores it and sends it in the `Authorization` header on every request.

14. **Why hash passwords? Why bcrypt?**
    If the database leaks, attackers shouldn't get real passwords. bcrypt is deliberately slow and
    salted, which makes brute-force and rainbow-table attacks impractical.

15. **What is inside your JWT? Can a user edit it?**
    The user id and an expiry. Users can read it but can't change it, because the signature (made with the
    server-only `JWT_SECRET`) would no longer match and the server would reject it.

16. **How do you stop one user from accessing another's resume?**
    The `protect` middleware identifies the user from the token, and every database query includes
    `userId: req.userId`. Someone else's resume id simply returns "not found".

17. **Why does login say "Invalid email or password" for both mistakes?**
    To avoid *user enumeration* — revealing which emails have accounts.

18. **Is the app safe from XSS?** React escapes rendered text, and links are filtered on the server and
    in the browser — only web, email and phone links are allowed, even when disguised with hidden characters.
    Tokens in `localStorage` would still be exposed if XSS happened, so an HTTP-only cookie is a possible improvement.

19. **Where are secrets kept?** In `server/.env` locally (git-ignored) and in Vercel environment
    variables in production. The repository only contains `example.env` with placeholders.

**Frontend**

20. **Why React?** Component reuse and automatic re-rendering on state change — ideal for a live preview.

21. **How does the live preview work?** All forms edit one state object; the preview is a template
    component that receives that object as props, so it re-renders on every change.

22. **How do you detect unsaved changes?** The page stores a JSON snapshot after each save and compares it
    with the current state; if different, it shows the indicator and warns on leaving.

23. **Why Redux if React has state?** Login information is needed by many unrelated components; a global
    store avoids passing it through every level.

24. **How are thumbnails generated?** The real template is rendered at 816 px wide and scaled down with
    CSS `transform: scale()`, recalculated with a `ResizeObserver`.

25. **How does drag and drop work?** HTML5 drag events: the card writes its id into `dataTransfer`,
    the folder handles `drop` and calls the update API.

26. **How is the PDF made?** With the browser's print engine; print CSS hides everything except the
    resume and sets the page size. It gives a real text PDF that ATS software can read.

**AI**

27. **How do you use the AI?** Through Groq's official SDK (`groq-sdk`), which calls Groq-hosted open models such as Llama 3.3 70B.
    Prompts ask for JSON in a fixed structure (JSON mode).

28. **What if the AI returns something wrong or malicious?** The server parses it defensively, clamps
    numbers, checks types, caps lists, drops unknown sections and invalid targets, and takes original text
    from the database. The AI can never write directly to the database.

29. **Why Groq, and what if a model is retired?** Groq serves open models very fast with a free tier and
    JSON mode. The model is either set with `GROQ_MODEL` or chosen automatically from the models the key can
    use, so a retired model never breaks the app. All AI code lives in `configs/ai.js`, so switching provider
    would only change that one file.

30. **Why extract PDF text in the browser?** Privacy and speed: the file never leaves the user's machine;
    only its text is sent.

**Testing & deployment**

31. **How did you test the project?** 382 automated tests at three levels: unit tests of individual
    functions, black-box API tests and Playwright end-to-end tests, run on an isolated copy of the app
    with its own database, plus linting.

32. **What's the difference between the test types?** Unit tests check single functions quickly (for
    example, 5,000 disguised script links); API tests check server rules and security directly;
    end-to-end tests check complete user journeys in a real browser.

33. **How is it deployed?** On Vercel: static frontend + the API as a serverless function, with MongoDB Atlas
    as the database and secrets set as environment variables.

34. **What was the hardest part?** Good answers: making the AI output reliable (sanitisation), keeping the
    PDF export clean, supporting both local and serverless runtimes with one codebase — or the security
    bug the tests caught (operator injection in the update endpoint) and how allow-list sanitising fixed it.

35. **What would you improve next?** Email verification/password reset, HTTP-only cookies, a shared
    (Redis) store for rate limits, server-side PDF generation, version history.

**Security deep-dive (common follow-ups)**

- **What is NoSQL/operator injection and how did you prevent it?** In MongoDB, keys like `$set` or `$ne`
  are commands. If a server passes user JSON straight into a query or update, an attacker can send
  `{"$set": {"userId": "someone-else"}}`. Scriptorium never forwards user JSON: `buildResumeUpdate`
  copies only known fields, checks each type, rejects any key starting with `$`, and builds the
  `$set` itself. The automated tests try exactly these attacks.
- **How does rate limiting work?** `express-rate-limit` counts requests in a time window. Sign-in counts
  only *failed* attempts per email + IP, so an attacker can't lock out a real user from another network;
  after 10 failures it answers `429 Too Many Requests`.
- **Why keep uploads in memory?** Nothing is left on the server's disk (the tests found that the earlier
  disk-based setup never deleted files), and serverless platforms have read-only disks anyway.
- **What does the central error handler do?** Every error flows to one middleware that maps known cases
  (bad JSON, too large, invalid id, duplicate, bad upload) to proper status codes and returns
  `{ message }`; unknown errors become a generic 500 and are only logged.

**Tricky follow-ups**

36. **What happens if the AI key is missing?** The server still starts; AI endpoints return a clear
    "not configured" message; everything else keeps working.

37. **What happens if the database is down?** The API responds `503 Database unavailable` instead of crashing,
    and retries the connection on the next request.

38. **How do you handle two resumes with the same name?** Titles don't need to be unique; each resume has
    its own database id.

39. **Why store the token in localStorage?** It survives page reloads and is simple with a bearer-token API;
    the trade-off (XSS exposure) is known and listed as future work.

40. **How would the app scale to many users?** The API is stateless (JWT), so more instances or serverless
    functions can run in parallel; MongoDB Atlas can scale up and add indexes (e.g. on `userId`).
