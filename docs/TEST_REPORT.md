# Test Report

**How to run:** `npm test` (unit + API + end-to-end). The API and browser suites run against an
isolated test server and database. AI-provider calls are excluded (they need a live API key); AI
input validation, error messages and the "no key configured" behaviour are tested.

## Results

| Suite | Tests | Result |
| --- | --- | --- |
| Unit (`tests/unit/`) | 122 | **122 pass** |
| API (`tests/api/`) | 175 | **175 pass** |
| End-to-end in Edge (`tests/e2e/`) | 85 | **85 pass** |
| **Total** | **382** | **382 pass · 0 fail** |

Testing was done in two rounds. **Round 2** added a unit suite and much harder API and browser tests
(fuzzing, forged tokens, prototype pollution, 100,000-level nested JSON, hostile data planted
directly in the database, PDF import). It found 10 more defects, listed first below. **Round 1**
(154 tests) found 45 defects. Every defect is fixed, and the tests that found them now guard
against them coming back (regression tests).

## New features — tested

The fresher / student option, hyperlinks, achievements, one-click PDF download and the four new
templates (Graduate, Elegant, Sidebar, Compact) and seven new fonts came with 33 more tests:

- **Unit:** PDF page cuts never pass through a line of text (one and two columns, very tall blocks),
  file names are safe on every operating system, the contact-line helper, and the sanitiser rules
  for resume type, links (max 20, unsafe ones dropped) and achievements (max 50).
- **API:** fresher resumes start on the Graduate template, invalid types are rejected, unsafe or
  blank links are dropped, limits are enforced, and duplicates and public links include the new fields.
- **Browser:** creating a fresher resume, switching type mid-edit (the open step is kept), adding
  links with quick-add (an unsafe one is flagged and never rendered), achievements, and the real
  downloaded PDF — its file name, page count and clickable link annotations — for every new template.
  The hostile-data template test now covers all 12 templates, including links and achievements.

## Round 2 — all fixed ✅

| # | Severity | Bug | Found by | Fix applied |
| --- | --- | --- | --- | --- |
| R1 | **High** | **Disguised script links on shared resumes.** The server only blocked links starting with `javascript:`, but browsers ignore tabs and control characters inside a scheme, so `java\tscript:…` or `\u0001javascript:…` passed. The templates then rendered project and certificate links unfiltered. | Review, then unit fuzzing (5,000 disguised links) and a browser test with hostile data planted in the database | Server: allow-list (`http`, `https`, `mailto`, `tel`) after removing hidden characters (`resumeController.js`). Client: every template link goes through `toHref()` (`configs/links.js`) |
| R2 | Medium | **Deeply nested JSON crashed requests.** A 1 MB body nested 100,000 levels deep overflowed the call stack in the operator check, returning a 500 | Unit + API test | `hasOperatorKeys` walks the data with a loop instead of recursion (`utils/validate.js`) |
| R3 | Medium | **"Invalid Date" on resumes.** 7 of 8 templates showed "Invalid Date" for dates that aren't `YYYY-MM` — e.g. "2020", "Present" or dates from a PDF import | Review, then a browser test for each template | One shared `formatMonth()` (`configs/resume.js`) that shows anything unusual as typed |
| R4 | Medium | **Broken `http://` links.** Every template turned `http://site.com` into `https://http://site.com` | Unit + browser test | `toHref()` keeps links that already have a scheme; `displayLink()` shortens them for display |
| R5 | Low | **Numeric ids.** A validly signed token with a numeric `userId` returned 400 ("Invalid value for _id") instead of 401; the AI analyse endpoint had the same gap for `resumeId` | API test | Only string ids are accepted (`isObjectId`) in `authMiddleware.js` and `aiController.js` |
| R6 | Low | **Missing security headers** — no `X-Content-Type-Options: nosniff`, framing allowed | API test | Headers added in `app.js` (API) and `vercel.json` (website) |
| R7 | Low | Logged-in visitors were still offered *Log in / Sign up* in the footer, and *Try the Enhancer* sent them to sign up | Browser test | Footer and Enhancer link follow the logged-in state |
| R8 | Low | Avatar initials were wrong for names with double spaces ("Ana  Lima" → "A") | Browser test | Split on any whitespace (`Navbar.jsx`) |
| R9 | Performance | **Slow first load.** Everything, including pdf.js (~400 kB), was one 1,129 kB file (342 kB compressed). Scanned PDFs with no text were sent as empty imports | Build output + browser tests | pdf.js and the app pages load only when needed: the first visit now downloads 681 kB (209 kB compressed). Scanned PDFs get a clear message |
| R10 | Low | AI error hints only mentioned `server/.env`, which is wrong on Vercel | Review | Messages mention both `server/.env` and Vercel's Environment Variables |

## Round 1

The first run (API 118 tests, end-to-end 36 tests: 109 pass · 45 fail) uncovered the defects below. Each was fixed, and the same tests now pass, so they
also guard against the bugs coming back (regression tests). Items marked *review* were found by code
review while documenting the code and were fixed as well.

### High severity — all fixed ✅

| # | Bug | How it showed up | Fix applied |
| --- | --- | --- | --- |
| H1 | **Operator injection in resume update** | Sending `resumeData: { "$set": { "userId": "<someone else>" } }` (or an array "pipeline") to `PUT /api/resumes/update` moves a resume into another user's account, bypasses the folder-ownership check, or (`$unset`) leaves it with no owner. Confirmed manually. | Build the update from an allow-list of schema fields; reject keys starting with `$` and array bodies (`controllers/resumeController.js`). |
| H2 | **No rate limiting** on login/register | 30 wrong passwords in a row are all answered normally — password guessing is unlimited. | `express-rate-limit` on `/api/users/login` and `/register` (and AI routes). |
| H3 | **Unlimited, unfiltered uploads that are never deleted** | Any file type and any size (15 MB+ tested) is written to the server's temp folder, and the temp file is never removed — even after success. Repeated uploads fill the disk. | Multer `limits.fileSize` (e.g. 5 MB) + `fileFilter` for images + delete `req.file.path` in a `finally` (`configs/multer.js`, `resumeController.js`). |

### Medium severity — all fixed ✅

| # | Bug | How it showed up | Fix applied |
| --- | --- | --- | --- |
| M1 | Wrong data types accepted | `personal_info: "nope"` or `["a","b"]` returns 200 and corrupts the resume. | Validate shape / `runValidators: true`. |
| M2 | Deleted accounts keep working | A token of a deleted user can still create resumes and folders (orphans) and read old data. | Check the user exists in `authMiddleware.js`. |
| M3 | No email format validation | `notanemail`, `a@`, `x@y` all register. | Validate format in `registerUser`. |
| M4 | Public link leaks internal ids | `GET /api/resumes/public/:id` returns the owner's `userId` and `folderId`. | `.select("-userId -folderId -__v")`. |
| M5 | Error responses leak internals | Malformed JSON, oversize bodies and upload errors return **HTML pages with stack traces**; other errors return raw Mongoose/bcrypt/MongoDB text (`Cast to ObjectId failed…`, `E11000 duplicate key…`); server faults are reported as 400. | A final JSON error-handling middleware in `app.js`; generic 500 messages; map known errors to 400/404/409/413. |
| M6 | Unsaved edits lost on in-app navigation | Clicking *Workspace* in the builder discards unsaved changes without asking (closing the tab does warn). | React Router `useBlocker` in `ResumeBuilder.jsx`. |
| M7 | Builder overflows on phones | At 390 px the page is 536 px wide (the section tab bar forces the column wider). | `min-w-0` on the grid columns in `ResumeBuilder.jsx`. |
| M8 | *review* — cancelling the photo picker removes the photo | In Chrome, cancelling the file dialog sets the image to `undefined`. | Only update when a file was chosen (`PersonalInfoForm.jsx`). |
| M9 | *review* — typing lost during "AI Enhance" | Edits made while an experience description is being enhanced are overwritten. | Functional state update (`ExperienceForm.jsx`). |

### Low severity — all fixed ✅

| # | Bug | Fix applied |
| --- | --- | --- |
| L1 | Deleting a nonexistent or someone else's resume reports "deleted successfully" (nothing is actually deleted); malformed ids return raw CastError text on get/update/delete/public | 404 when nothing matched; `isValidObjectId` guards |
| L2 | A resume title can be saved empty (API and UI); no length limits on title, name, email | Trim + default title; `maxlength` in models |
| L3 | Invalid colours accepted: design panel saves `#zzz`; folder colours accept any string | Validate hex on client and server |
| L4 | Skills entry `"React, react"` adds both | Case-insensitive de-duplication within the entry |
| L5 | Folders sorted case-sensitively (Alpha, Delta, beta…); duplicate folder names allowed | Collation sort; uniqueness check |
| L6 | Unknown URLs show a blank page | Catch-all "Page not found" route |
| L7 | A rejected saved token stays in localStorage | Remove it when `/api/users/data` returns 401 |
| L8 | `Authorization: Bearer <token>` is rejected (the standard format) | Strip an optional `Bearer ` prefix |
| L9 | `X-Powered-By: Express` header sent | `app.disable("x-powered-by")` |
| L10 | Wrong status codes: `enhance-pro-sum` returns 404 for missing input; `upload-resume` returns 200 instead of 201 | Correct the codes |
| L11 | Requests with no body return confusing "Cannot destructure…" errors (Express 5) | `req.body \|\| {}` |
| L12 | *review* — Ctrl+S saves even when nothing changed or while already saving | Guard on `isDirty` / `saving` |
| L13 | *review* — Enhancer: any error shows the "check API key" hint; *Re-analyse* discards accepted-but-unsaved changes without asking | Narrow the check; confirm first |
| L14 | *review* — keyboard/touch access: folder rename/delete only appear on hover; resume cards aren't focusable | `focus-within`, `tabIndex`, Enter handler |
| L15 | *review* — toast notifications still use the old gold colour palette | Update `App.jsx` toast styles |
| L16 | *review* — dropped non-PDF files go straight to the PDF reader; dialogs can be double-submitted | Type check; busy state |

---

## What passed (strengths worth mentioning)

- Password hashes never appear in any response; NoSQL-injection payloads on login never log in or crash.
- Same error for wrong password and unknown email (no account enumeration).
- Every bad-token variant (missing, garbage, wrong secret, expired, `alg: none`, tampered) returns 401 on all 15 protected routes.
- Users can't read, edit, duplicate, rename or delete other users' resumes or folders.
- Duplicating, folder deletion (resumes kept), sorting and 20 parallel updates/creates behave correctly.
- Full builder journey persists every section after reload; design changes apply live and persist.
- One-page PDF export; public/private links; `javascript:` links are neutralised (no script runs).
- Sign-up/log-in (at `/signup` and `/login`), session persistence and log-out; drag-and-drop filing; menus, search and sort.
- Prototype-pollution payloads (`__proto__`, `constructor.prototype`) never reach the database or change an account.
- Folder names containing regex characters (`.*`, `(`, `C++`) are matched literally; renaming a folder only by case works.
- 10 parallel duplicates create 10 distinct copies; unicode (emoji, Arabic, Chinese, combining marks) round-trips exactly.
- Successful log-ins are never rate limited; one account's lock-out doesn't affect others; AI calls are limited per user.
- The landing page: headline animation (and none with reduced motion), every in-page link has a section, mobile menu, no horizontal scrolling at 375–390 px.
