# Scriptorium — AI Resume Builder

**Build, improve, design and organise every version of your resume in one place.**

Scriptorium is a full-stack web application. You can write a resume from scratch or upload the PDF
you already have, get an AI review that scores it and suggests better wording, choose a professional
design, and keep all your versions organised in folders.

**🔗 Live demo:** https://scriptorium-ai-resume-enhancer.vercel.app/

**👤 Author:** Bhavya Thakur · **📘 Project guide:** [how everything works, in plain language](docs/PROJECT_GUIDE.md)

---

## Contents

1. [What is Scriptorium?](#what-is-scriptorium)
2. [Features](#features)
3. [How it works](#how-it-works)
4. [Tech stack](#tech-stack)
5. [Installation guide](#installation-guide)
6. [Running the tests](#running-the-tests)
7. [Project structure](#project-structure)
8. [API reference](#api-reference)
9. [Security](#security)

---

## What is Scriptorium?

Job seekers usually keep several versions of their resume — one per role or company — scattered
across Word files, Google Docs and downloads folders. It is hard to know which version is the latest,
whether it is any good, or what a recruiter will think of it.

Scriptorium solves this with one workspace:

| Problem | How Scriptorium helps |
| --- | --- |
| Starting from a blank page is slow | A guided editor with a live preview and a special **fresher / student** mode — or upload your existing PDF and the AI fills in every section |
| You don't know if your resume is good | The **AI Enhancer** gives a score out of 100, section scores, strengths, weaknesses and line-by-line rewrites |
| Every job needs a tailored version | Paste a job description to see your match percentage and the keywords you are missing; duplicate a resume to tailor it |
| Formatting takes hours | 12 templates, 12 preset colours (or any colour) and 16 fonts — change the design without retyping anything |
| Files get lost | Every resume is saved to your account and organised in colour-coded folders |

---

## Features

### 1. Resume Builder
- A guided editor: personal details, summary, experience, education, projects, skills,
  certifications and achievements
- **Fresher / student option**: education and projects come first, a *Career Objective* replaces the
  summary, internships replace work experience, and the AI adjusts its advice
- **Hyperlinks**: LinkedIn, GitHub and your website appear as clickable names (not long addresses),
  and you can add more links — portfolio, LeetCode, Behance — clickable on every template and in the PDF
- **Upload an existing PDF**: the text is read in your browser and the AI turns it into editable sections
- Live preview at true page size (with a page count) while you type, **autosave**, `Ctrl + S`, and a warning
  before you leave with unsaved changes; edits from another tab are never silently overwritten
- Reorder entries with Move up / down, **Undo** a removed entry, and switch steps with `Alt + ←/→`
- **Download PDF in one click** (named after you, multi-page, with clickable links), print a
  text-based PDF, or share a public, read-only link

### 2. AI Resume Enhancer — the flagship feature
- Overall **score (0–100)** with a one-line verdict and a score for each section
- **Job-description matching**: a match percentage plus the missing keywords, which you can add in one click
- **Rewrites shown side by side** with your original text — accept, dismiss or undo each one, then save
- One-click AI improvements for the summary and job descriptions inside the editor

### 3. Custom Templates
- 12 templates: Classic, Modern, Portrait, Minimal, Creative Visual, Minimalist, Executive,
  Corporate ATS, **Graduate** (for freshers), **Elegant**, **Sidebar** and **Compact**
- 12 preset accent colours or any custom colour, and 16 typefaces — from Inter, Roboto and Poppins
  to Merriweather, Source Serif and JetBrains Mono
- Template thumbnails show **your own content**, so you can compare designs at a glance

### 4. Organised Workspace
- Colour-coded **folders** — drag and drop a resume onto a folder to file it
- **Duplicate** a resume to make a tailored version while keeping the original
- Search, sort, and switch between a grid of live thumbnails and a compact list (`/` to search, `N` for a new resume)
- Make a resume public or private and copy its share link straight from the ⋯ menu
- New here? Start from a finished example resume instead of a blank page

### 5. Account
- **Settings** page: change your name or password (other devices are signed out), or delete your account

---

## How it works

**For a user:** sign up → build or upload a resume → run the AI review → pick a design → download or share.

**Under the hood:**

```mermaid
flowchart LR
    U[Browser<br/>React app] -- "/api requests<br/>(JWT token)" --> A[Express API]
    A --> D[(MongoDB<br/>users, resumes, folders)]
    A --> G[Groq AI<br/>Llama models]
    A --> I[ImageKit<br/>profile photos]
```

- The **React** frontend handles the editor, previews and PDF export. PDF uploads are converted to
  text in the browser.
- The **Express** API checks who you are (a JWT token), validates every input and stores your data in
  **MongoDB**.
- AI requests go from the API to **Groq**, which runs large language models. The API checks every AI
  answer before using it.
- In production, the website and the API are deployed together on **Vercel**, so they share one link.

---

## Tech stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 19, Vite 7, Tailwind CSS 4, shadcn/ui-style components, Framer Motion, Redux Toolkit, React Router 7, lucide-react icons |
| PDF | jsPDF + html2canvas-pro (one-click download with clickable links), pdf.js via react-pdftotext (import) |
| Backend | Node.js, Express 5, Mongoose 8, JSON Web Tokens, bcryptjs, Multer, express-rate-limit |
| AI | Groq (official `groq-sdk`), JSON mode, automatic model selection |
| Database & storage | MongoDB (local Docker or MongoDB Atlas), ImageKit for photos |
| Testing | Node.js test runner, Playwright (Microsoft Edge / Chrome) |
| Hosting | Vercel (static website + serverless API) with MongoDB Atlas |

---

## Installation guide

### What you need

| Tool | Why | Get it |
| --- | --- | --- |
| **Node.js 20 or newer** | Runs the app | [nodejs.org](https://nodejs.org) (choose the LTS version) |
| **Git** | Downloads the code | [git-scm.com](https://git-scm.com) |
| **A MongoDB database** — *one* of: | Stores accounts and resumes | |
| &nbsp;&nbsp;• Docker Desktop (local database) | Easiest for development | [docker.com](https://www.docker.com/products/docker-desktop/) |
| &nbsp;&nbsp;• MongoDB Atlas (free cloud database) | Needed for Vercel | [mongodb.com/atlas](https://www.mongodb.com/atlas) |
| A Groq API key *(optional)* | Turns on the AI features | [console.groq.com/keys](https://console.groq.com/keys) |

### Step 1 — Download the code

```bash
git clone https://github.com/bhavyxthakur/scriptorium.git
cd scriptorium
```

### Step 2 — Install the dependencies

```bash
npm install
```

This installs the frontend and the backend together (the project uses npm workspaces).

### Step 3 — Create your settings file

```bash
cp server/example.env server/.env
```

On Windows Command Prompt, use `copy server\example.env server\.env` instead.
Open `server/.env` and fill in the values:

| Variable | Required? | What to put |
| --- | --- | --- |
| `MONGODB_URI` | **Yes** | `mongodb://localhost:27017` for Docker, or your Atlas link (`mongodb+srv://…`) |
| `JWT_SECRET` | **Yes** | Any long random text. Generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `GROQ_API_KEY` | For AI | Your Groq key (starts with `gsk_`) |
| `IMAGEKIT_PRIVATE_KEY` | For photos | Your ImageKit private key |
| `GROQ_MODEL` | No | A specific Groq model; leave empty to choose the best one automatically |
| `MONGODB_DB` | No | Database name (default `Scriptorium`) |
| `PORT` | No | API port (default `3000`) |
| `CORS_ORIGIN` | No | Comma-separated list of websites allowed to call the API |
| `RATE_LIMIT_LOGIN` / `_REGISTER` / `_AI` | No | Change the limits (default: 10 failed log-ins per 15 min, 20 sign-ups per hour, 30 AI calls per 10 min) |

The app works without the AI and ImageKit keys — those features simply explain that they are not set up.
`server/.env` is git-ignored, so your keys are never uploaded.

### Step 4 — Start everything

If you use Docker, open Docker Desktop first. Then run:

```bash
npm run dev
```

This single command starts the database (if Docker is running), the API on port 3000 and the website
on port 5173.

### Step 5 — Open the app

Go to **http://localhost:5173**, click **Sign up**, and create your first resume.

### Useful commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the database, API and website with live reload |
| `npm run build` | Build the website for production (`client/dist`) |
| `npm start` | Build, then serve the website and API together on port 3000 |
| `npm test` | Run every test (see below) |
| `npm run lint` | Check the frontend code style |
| `npm run test:ai` | Check your Groq key with 15 requests and explain any failure |

<details>
<summary><b>Troubleshooting</b></summary>

| Problem | Fix |
| --- | --- |
| "Database unavailable" | Start Docker Desktop, or check `MONGODB_URI`. For Atlas, allow your IP under *Network Access* |
| `querySrv ECONNREFUSED` with Atlas | Your network's DNS blocks Atlas lookups; the app falls back to public DNS automatically. You can also set `DNS_SERVERS=8.8.8.8` |
| AI says "not configured" | Add `GROQ_API_KEY` to `server/.env` and restart, then run `npm run test:ai`. (In production users only see "AI features are temporarily unavailable"; the reason is in the server log) |
| Port already in use | Close the other app using port 3000/5173, or set `PORT` in `server/.env` |

</details>

---

## Running the tests

```bash
npm test             # everything
npm test -- unit     # unit tests only (no database needed)
npm test -- api      # API tests
npm test -- e2e      # browser tests
```

The API and browser tests run against an **isolated copy of the app**: a separate port, a separate
`Scriptorium_test` database and test-only secrets. Your own data and `.env` file are never touched.
These suites need Docker for the test database and Microsoft Edge (or Chrome, with `PW_CHANNEL=chrome`).

| Suite | Tests | What it covers |
| --- | --- | --- |
| Unit | 122 | Link safety (with 5,000 fuzzed attack strings), date formatting, the input sanitiser, PDF page splitting, template helpers, consistency between the code and the landing-page claims |
| API | 175 | Sign-up and log-in, account settings (name, password change, account deletion), tokens and sign-out of other devices, resumes, save conflicts between tabs, fresher resumes, links and achievements, folders, uploads, rate limits, injection and prototype-pollution attempts, extreme payloads |
| Browser (E2E) | 85 | Landing page, Log in / Sign up, account settings, the builder (autosave, undo, reordering, save conflicts), fresher mode, links, achievements, design panel, PDF download (pages and clickable links), PDF import, workspace, sharing, all 12 templates with hostile data, mobile layout |

See [docs/TEST_REPORT.md](docs/TEST_REPORT.md) for the bugs these tests found and how they were fixed.

---

## Project structure

```
.
├── api/index.js              # Vercel serverless entry → the Express app
├── client/                   # React website
│   └── src/
│       ├── pages/            # Home, AuthPage + Login, Workspace, ResumeBuilder, Enhancer, PublicResume
│       ├── components/
│       │   ├── ui/           # shadcn-style components (button, animated hero) and shared UI
│       │   ├── home/         # landing-page sections
│       │   ├── builder/      # editor forms and design panel
│       │   ├── workspace/    # folders, resume cards, dialogs
│       │   ├── resume/       # live preview and thumbnails
│       │   └── layout/       # app navigation bar
│       ├── templates/        # the 12 resume templates + shared helpers (parts.js)
│       ├── configs/          # API client, design registry, safe links, resume helpers
│       ├── lib/              # cn() class-name helper, PDF download (pdf.js)
│       └── app/              # Redux store and auth state
├── server/                   # Express API
│   ├── app.js                # middleware and routes (shared by local server and Vercel)
│   ├── server.js             # local entry point
│   ├── configs/              # MongoDB, Groq AI, ImageKit, uploads
│   ├── controllers/          # users, resumes, folders, AI
│   ├── middlewares/          # authentication, rate limits, error handling
│   ├── models/               # User, Resume, Folder
│   ├── routes/
│   ├── utils/                # errors and validation helpers
│   └── example.env           # template for server/.env
├── scripts/                  # local database starter, AI key diagnostics
├── tests/                    # unit, API and browser test suites
├── docs/                     # project guide and test report
├── package.json              # root scripts: dev, build, start, test, lint
└── vercel.json               # Vercel build, headers and routing
```

---

## API reference

All routes start with `/api`. Routes marked ✓ need the login token in the `Authorization` header.

<details>
<summary><b>Show all endpoints</b></summary>

| Method | Route | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | — | Check that the API is running |
| POST | `/users/register` | — | Create an account (returns a token) |
| POST | `/users/login` | — | Log in (returns a token) |
| GET | `/users/data` | ✓ | The logged-in user's profile |
| GET | `/users/resumes` | ✓ | The user's resumes, most recently edited first |
| PUT | `/users/me` | ✓ | Change your name — body `{ name }` → `{ user }` |
| PUT | `/users/password` | ✓ | Change your password — body `{ currentPassword, newPassword }` → `{ message, token }`; signs out your other devices |
| DELETE | `/users/me` | ✓ | Delete your account with all its resumes and folders — body `{ password }` |
| POST | `/resumes/create` | ✓ | Create a resume (`resume_type`: `standard` or `fresher`) |
| PUT | `/resumes/update` | ✓ | Save a resume (JSON, or a form with a photo). Optional `expectedUpdatedAt` → `409` if it was changed in another tab |
| POST | `/resumes/duplicate/:id` | ✓ | Copy a resume |
| DELETE | `/resumes/delete/:id` | ✓ | Delete a resume |
| GET | `/resumes/get/:id` | ✓ | Open one of your resumes |
| GET | `/resumes/public/:id` | — | View a resume its owner has made public |
| GET, POST | `/folders` | ✓ | List or create folders |
| PUT, DELETE | `/folders/:id` | ✓ | Rename/recolour or delete a folder |
| POST | `/ai/analyze` | ✓ | AI review, optionally against a job description |
| POST | `/ai/enhance-pro-sum` | ✓ | Improve a professional summary |
| POST | `/ai/enhance-job-desc` | ✓ | Improve a job description |
| POST | `/ai/upload-resume` | ✓ | Turn PDF text into a structured resume |

</details>

Errors are always JSON `{ message }`. Saving with `expectedUpdatedAt` (the `updatedAt` you loaded) is
refused with `409` when the resume changed since; without it the save always applies. If a photo upload
fails, the text is still saved and the `200` response carries a `warning`.

---

## Security

- Passwords are hashed with **bcrypt** and never returned; log-in tokens (**JWT**) expire after 7 days
  and stop working as soon as an account is deleted or its password is changed (other devices are signed out)
- Log-in takes the same time whether or not an email is registered
- Every resume and folder query is limited to its owner, so one user can never read or change another's data
- Input is rebuilt field by field with type checks, which blocks MongoDB operator injection and
  prototype pollution, and handles even extremely deep or large payloads safely
- Links in resumes are filtered on the server **and** in the browser, so a shared resume can't run
  scripts (including disguised `java\tscript:` links)
- **Rate limits** against password guessing (log-in, password change, account deletion), sign-up spam and AI overuse
- Uploads accept images only (JPEG/PNG/WebP, max 4 MB) and are processed in memory
- Security headers (`nosniff`, no framing, strict referrer); errors are returned as clean JSON
  without stack traces or database details. In production, configuration problems (missing API keys,
  environment variables) are logged on the server and users get a generic message
- Secrets live in `.env` files that are never committed

---

## License

MIT © Bhavya Thakur
