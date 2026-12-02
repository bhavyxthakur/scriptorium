/**
 * AI Enhancer (route /app/enhance/:resumeId).
 *
 * Sends the saved resume (plus an optional job description) for AI analysis,
 * then shows the score, section feedback, strengths/weaknesses, missing
 * keywords and suggested rewrites.
 *
 * Nothing is written until "Save to resume". The page keeps the server copy
 * (`base`) untouched and derives a `working` copy from it by applying the
 * user's decisions — accepted rewrites and added keywords — which drives the
 * live preview and the pending-changes count. Saving sends only the fields the
 * Enhancer can change, then adopts the server's response as the new `base`.
 * While changes are pending, leaving the page (tab close or in-app
 * navigation) and re-analysing both ask for confirmation first.
 *
 * Reached from the builder toolbar and the workspace resume menu.
 */
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCheck,
  Loader2,
  PenLine,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useBlocker, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import api, { errorMessage } from "../configs/api";
import { normalizeResume } from "../configs/resume";
import Loader from "../components/ui/Loader";
import DiscardChangesModal from "../components/ui/DiscardChangesModal";
import ScaledResume from "../components/resume/ScaledResume";
import ScoreRing from "../components/ui/ScoreRing";
import useTitle from "../lib/useTitle";
import { scoreTone } from "../components/ui/scoreTone";

// Display names for the section ids the analysis uses in `section_scores`.
const SECTION_LABELS = {
  personal_info: "Personal info",
  summary: "Summary",
  experience: "Experience",
  projects: "Projects",
  education: "Education",
  skills: "Skills",
  certification: "Certifications",
};

// Rotating button text while the (slow) analysis request is in flight.
const LOADING_LINES = [
  "Reading every line",
  "Evaluating your experience",
  "Comparing against the role",
  "Checking keywords",
  "Drafting suggestions",
];

// A rewrite targets either the summary or the `description` of one item:
// { id, section: "professional_summary" | "experience" | "project", index, original, improved, reason }.
// Returns that text as it currently stands in `resume`.
const getTargetText = (resume, rw) =>
  rw.section === "professional_summary"
    ? resume.professional_summary
    : resume[rw.section]?.[rw.index]?.description ?? "";

// Errors that point at the AI provider's key / access setup get an extra setup
// hint. Deliberately narrow: generic failures (timeouts, 500s, "Request failed
// with status code …") must not send the user off to check their API key.
const KEY_ERROR = /api key|denied access|not configured|\b40[13]\b/i;

// The last analysis of each resume is kept for this browser tab (sessionStorage),
// so leaving to edit and coming back doesn't throw away a ~20 s AI review. It is
// only restored while the resume is unchanged (same updatedAt), because rewrites
// point at entries by position.
const storageKey = (resumeId) => `scriptorium-analysis-${resumeId}`;
const readStored = (resumeId) => {
  try {
    return JSON.parse(sessionStorage.getItem(storageKey(resumeId)) || "null");
  } catch {
    return null;
  }
};
const writeStored = (resumeId, value) => {
  try {
    if (value) sessionStorage.setItem(storageKey(resumeId), JSON.stringify(value));
    else sessionStorage.removeItem(storageKey(resumeId));
  } catch {
    /* storage full or blocked: the analysis simply isn't remembered */
  }
};

// Card heading naming what a rewrite applies to, e.g. "Experience · Engineer at Acme".
const rewriteLabel = (resume, rw) => {
  if (rw.section === "professional_summary") return "Professional summary";
  const item = resume[rw.section]?.[rw.index];
  if (rw.section === "experience")
    return `Experience · ${[item?.position, item?.company].filter(Boolean).join(" at ") || `#${rw.index + 1}`}`;
  return `Project · ${item?.name || `#${rw.index + 1}`}`;
};

const Enhancer = () => {
  const { resumeId } = useParams();

  const [base, setBase] = useState(null); // resume as saved on the server
  const [loadError, setLoadError] = useState(""); // the resume itself couldn't be fetched
  const [jobDescription, setJobDescription] = useState("");
  const [analysis, setAnalysis] = useState(null);
  const [analysing, setAnalysing] = useState(false);
  const [loadingLine, setLoadingLine] = useState(0);
  const [error, setError] = useState(""); // the last analysis request failed
  const [decisions, setDecisions] = useState({}); // rewriteId -> "accepted" | "dismissed"
  const [addedKeywords, setAddedKeywords] = useState([]); // missing keywords the user chose to add to skills
  const [saving, setSaving] = useState(false);
  const [confirmReanalyse, setConfirmReanalyse] = useState(false);
  const [version, setVersion] = useState(null); // server updatedAt of `base`, sent back on save
  useTitle(base ? `AI review · ${base.title}` : "AI review");

  // A load failure gets its own full-page state (see below), separate from
  // analysis errors. A remembered analysis of this exact version is restored.
  useEffect(() => {
    api
      .get("/api/resumes/get/" + resumeId)
      .then(({ data }) => {
        setBase(normalizeResume(data.resume));
        setVersion(data.resume.updatedAt || null);
        const stored = readStored(resumeId);
        if (stored && data.resume.updatedAt && stored.version === data.resume.updatedAt) {
          setAnalysis(stored.analysis);
          setJobDescription(stored.jobDescription || "");
          setDecisions(stored.decisions || {});
          setAddedKeywords(stored.addedKeywords || []);
        }
      })
      .catch((err) => setLoadError(errorMessage(err)));
  }, [resumeId]);

  // Remember the current analysis and the user's choices for this tab.
  useEffect(() => {
    if (!analysis || !version) return;
    writeStored(resumeId, { version, analysis, jobDescription, decisions, addedKeywords });
  }, [resumeId, version, analysis, jobDescription, decisions, addedKeywords]);

  useEffect(() => {
    if (!analysing) return;
    const t = setInterval(() => setLoadingLine((i) => (i + 1) % LOADING_LINES.length), 1800);
    return () => clearInterval(t);
  }, [analysing]);

  // Working copy: `base` with every accepted rewrite and added keyword applied.
  // Rebuilt from scratch (deep clone) on each change, so Undo is simply
  // removing a decision and `base` is never mutated. Keywords already present
  // in the skills (case-insensitively) are not duplicated.
  const working = useMemo(() => {
    if (!base) return null;
    const next = structuredClone({ ...base, personal_info: { ...base.personal_info } });
    for (const rw of analysis?.rewrites || []) {
      if (decisions[rw.id] !== "accepted") continue;
      if (rw.section === "professional_summary") next.professional_summary = rw.improved;
      else if (next[rw.section]?.[rw.index]) next[rw.section][rw.index].description = rw.improved;
    }
    const lower = next.skills.map((s) => s.toLowerCase());
    for (const k of addedKeywords) if (!lower.includes(k.toLowerCase())) next.skills.push(k);
    return next;
  }, [base, analysis, decisions, addedKeywords]);

  // Unsaved changes = accepted rewrites whose text isn't in `base` yet, plus
  // skills added on top of `base`. After a save these fall back to 0 because
  // `base` now contains them (the rewrite cards then read "Saved").
  const pendingCount = useMemo(() => {
    if (!base || !working) return 0;
    const rewrites = (analysis?.rewrites || []).filter(
      (rw) => decisions[rw.id] === "accepted" && getTargetText(base, rw) !== rw.improved,
    ).length;
    return rewrites + (working.skills.length - base.skills.length);
  }, [base, working, analysis, decisions]);

  // Pending changes live only in this page's state, so guard every way of
  // losing them: tab close / reload (beforeunload) ...
  useEffect(() => {
    if (!pendingCount) return;
    const onUnload = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, [pendingCount]);

  // ... and in-app navigation (Back to builder, Edit, the navbar), which is
  // held back and confirmed with DiscardChangesModal.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) => pendingCount > 0 && currentLocation.pathname !== nextLocation.pathname,
  );
  const stayOnPage = useCallback(() => blocker.reset?.(), [blocker]);
  const discardAndLeave = useCallback(() => blocker.proceed?.(), [blocker]);
  const cancelReanalyse = useCallback(() => setConfirmReanalyse(false), []);

  // If the changes get saved while the dialog is open, let the navigation through.
  useEffect(() => {
    if (blocker.state === "blocked" && !pendingCount) blocker.proceed();
  }, [blocker, pendingCount]);

  // The API analyses the saved resume by id. A fresh analysis replaces all
  // suggestions, so previous decisions and added keywords are reset.
  const analyse = async () => {
    setConfirmReanalyse(false);
    setAnalysing(true);
    setError("");
    setLoadingLine(0);
    try {
      const { data } = await api.post("/api/ai/analyze", {
        resumeId,
        jobDescription: jobDescription.trim() || undefined,
      });
      setAnalysis(data.analysis);
      setDecisions({});
      setAddedKeywords([]);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setAnalysing(false);
    }
  };

  // Re-analysing would silently throw away accepted-but-unsaved changes, so ask first.
  const requestAnalyse = () => (pendingCount > 0 ? setConfirmReanalyse(true) : analyse());

  const decide = (id, value) => setDecisions((d) => ({ ...d, [id]: value }));

  // Accepts every rewrite the user hasn't explicitly dismissed.
  const acceptAll = () =>
    setDecisions((d) => {
      const next = { ...d };
      for (const rw of analysis.rewrites) if (next[rw.id] !== "dismissed") next[rw.id] = "accepted";
      return next;
    });

  const toggleKeyword = (k) =>
    setAddedKeywords((list) => (list.includes(k) ? list.filter((x) => x !== k) : [...list, k]));

  // Only the fields the Enhancer can change are sent, so nothing else on the
  // resume is overwritten.
  // `expectedUpdatedAt` makes the server refuse (409) if the resume was edited
  // elsewhere since it was loaded here, instead of overwriting those edits.
  const save = async () => {
    if (saving || !pendingCount) return;
    setSaving(true);
    try {
      const { data } = await api.put("/api/resumes/update", {
        resumeId,
        ...(version ? { expectedUpdatedAt: version } : {}),
        resumeData: {
          professional_summary: working.professional_summary,
          experience: working.experience,
          project: working.project,
          skills: working.skills,
        },
      });
      setBase(normalizeResume(data.resume));
      setVersion(data.resume.updatedAt || null);
      toast.success("Enhancements saved to your resume");
    } catch (err) {
      if (err?.response?.status === 409) {
        toast.error(
          "This resume was edited somewhere else since you opened it. Reload the page and run the review again so nothing is overwritten.",
          { duration: 8000 },
        );
      } else {
        toast.error(errorMessage(err));
      }
    } finally {
      setSaving(false);
    }
  };

  // Ctrl/Cmd + S saves pending changes, as in the builder.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.code === "KeyS") {
        e.preventDefault();
        save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // The resume itself failed to load (deleted, not the owner, network): there
  // is nothing to analyse, so show that instead of the analysis layout.
  if (loadError) {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center px-5 text-center">
        <div className="grid size-14 place-items-center rounded-xl bg-accent-500/10 ring-1 ring-accent-500/30">
          <AlertTriangle className="size-6 text-accent-400" />
        </div>
        <h1 className="heading mt-6 text-2xl">Couldn't load this resume</h1>
        <p className="mt-2 max-w-sm text-sm text-bone-500">{loadError}</p>
        <Link to="/app" className="btn btn-primary mt-8">
          <ArrowLeft className="size-4" /> Back to workspace
        </Link>
      </div>
    );
  }

  if (!base) return <Loader label="Loading resume" />;

  const skillsLower = working?.skills.map((s) => s.toLowerCase()) || [];
  // Skills already stored on the resume; their keyword chips are informational only.
  const savedSkillsLower = base.skills.map((s) => s.toLowerCase());
  // Setup instructions are for whoever runs the app, so only in development.
  const isKeyError = import.meta.env.DEV && KEY_ERROR.test(error);

  return (
    <div className="mx-auto max-w-[1500px] px-5 py-8 md:px-8">
      {/* Header */}
      <header className="flex flex-col justify-between gap-5 pb-8 md:flex-row md:items-end">
        <div>
          <Link to={`/app/builder/${resumeId}`} className="inline-flex items-center gap-2 text-sm text-bone-500 hover:text-bone-100">
            <ArrowLeft className="size-4" /> Back to builder
          </Link>
          <p className="eyebrow mt-5">Flagship</p>
          <h1 className="heading mt-2 text-3xl">AI Enhancer</h1>
          {base && (
            <p className="mt-1 text-sm text-bone-500">
              Reviewing “{base.title}”
            </p>
          )}
        </div>
        {analysis && (
          <div className="flex flex-wrap items-center gap-3">
            <span role="status" className={`text-sm ${pendingCount ? "text-bone-100" : "text-bone-500"}`}>
              {pendingCount ? `${pendingCount} unsaved ${pendingCount === 1 ? "change" : "changes"}` : "No pending changes"}
            </span>
            <button onClick={save} disabled={!pendingCount || saving} className="btn btn-primary">
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} Save to resume
            </button>
          </div>
        )}
      </header>

      <div className="grid gap-8 xl:grid-cols-12">
        {/* Left: target + scores */}
        <div className="space-y-6 xl:col-span-4">
          <section className="panel panel-accent p-6">
            <label className="block">
              <span className="label">Target job description · optional</span>
              <textarea
                rows={analysis ? 5 : 10}
                className="field"
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Paste the job posting here to get a match score and the keywords you're missing. Leave it empty for a general critique."
              />
            </label>
            <button onClick={requestAnalyse} disabled={analysing || !base} className="btn btn-primary btn-lg mt-4 w-full">
              {analysing ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
              {analysing ? `${LOADING_LINES[loadingLine]}…` : analysis ? "Re-analyse" : "Analyse my resume"}
            </button>
            {!analysis && !analysing && (
              <ul className="mt-5 space-y-2 text-xs text-bone-500">
                {[
                  "A score out of 100 with a verdict",
                  "Feedback on each section",
                  "Job match and missing keywords",
                  "Rewrites you can accept or dismiss",
                ].map((t) => (
                  <li key={t} className="flex items-center gap-2">
                    <Check className="size-3.5 text-accent-500" /> {t}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {error && (
            <section className="panel border-accent-500/50 p-5">
              <p className="flex items-center gap-2 text-sm font-medium text-accent-300">
                <AlertTriangle className="size-4" /> The analysis failed
              </p>
              <p className="mt-2 text-sm text-bone-300">{error}</p>
              {isKeyError && (
                <p className="mt-3 text-xs leading-relaxed text-bone-500">
                  The AI service needs a valid Groq key (it starts with gsk_) in{" "}
                  <code className="text-silver-300">GROQ_API_KEY</code> — in <code className="text-silver-300">server/.env</code> when
                  running locally (then restart), or in the Vercel project's Environment Variables (then redeploy).
                </p>
              )}
            </section>
          )}

          {analysis && (
            <>
              <section className="panel p-6 animate-rise">
                <div className="flex justify-around">
                  <ScoreRing value={analysis.score} label="Resume score" />
                  {/* != null: no job description means job_match is null or absent. */}
                  {analysis.job_match != null && <ScoreRing value={analysis.job_match} label="Job match" />}
                </div>
                <p className="mt-6 border-t border-ink-700 pt-5 text-center text-sm leading-relaxed text-bone-300">
                  {analysis.verdict}
                </p>
              </section>

              {analysis.section_scores.length > 0 && (
                <section className="panel p-6 animate-rise">
                  <p className="label">Section by section</p>
                  <div className="mt-3 space-y-4">
                    {analysis.section_scores.map((s) => (
                      <div key={s.section}>
                        <div className="flex items-baseline justify-between text-sm">
                          <span className="text-bone-100">{SECTION_LABELS[s.section] || s.section}</span>
                          <span className={`font-medium tabular-nums ${scoreTone(s.score)}`}>{s.score}</span>
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ink-700">
                          <div
                            className={`h-full rounded-full ${s.score >= 60 ? "bg-bone-300" : "bg-accent-500"}`}
                            style={{ width: `${s.score}%`, transition: "width 1s ease" }}
                          />
                        </div>
                        {s.comment && <p className="mt-1.5 text-xs leading-relaxed text-bone-500">{s.comment}</p>}
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>

        {/* Middle: findings + rewrites */}
        <div className="space-y-6 xl:col-span-5">
          {!analysis ? (
            <div className="panel flex h-full min-h-80 flex-col items-center justify-center p-10 text-center">
              <div className="grid size-14 place-items-center rounded-xl bg-accent-500/10 ring-1 ring-accent-500/30">
                {analysing ? <Loader2 className="size-6 animate-spin text-accent-400" /> : <Sparkles className="size-6 text-accent-400" />}
              </div>
              <h2 className="heading mt-6 text-xl">{analysing ? "Analysing your resume" : "Run an analysis to get started"}</h2>
              <p className="mt-2 max-w-sm text-sm text-bone-500">
                {analysing
                  ? "This usually takes 10–20 seconds."
                  : "Run the analysis to receive a critique and rewrites. Nothing changes until you accept and save."}
              </p>
            </div>
          ) : (
            <>
              {(analysis.strengths.length > 0 || analysis.weaknesses.length > 0) && (
                <section className="grid gap-4 sm:grid-cols-2 animate-rise">
                  <div className="panel p-5">
                    <p className="label text-bone-100"><ThumbsUp className="size-3.5" /> Strengths</p>
                    <ul className="mt-2 space-y-2 text-sm text-bone-300">
                      {analysis.strengths.map((s) => (
                        <li key={s} className="flex gap-2">
                          <Check className="mt-0.5 size-3.5 shrink-0 text-bone-500" /> {s}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="panel p-5">
                    <p className="label text-accent-300"><ThumbsDown className="size-3.5" /> Weaknesses</p>
                    <ul className="mt-2 space-y-2 text-sm text-bone-300">
                      {analysis.weaknesses.map((s) => (
                        <li key={s} className="flex gap-2">
                          <X className="mt-0.5 size-3.5 shrink-0 text-accent-400" /> {s}
                        </li>
                      ))}
                    </ul>
                  </div>
                </section>
              )}

              {analysis.missing_keywords.length > 0 && (
                <section className="panel p-5 animate-rise">
                  <div className="flex items-center justify-between">
                    <p className="label mb-0">Missing keywords</p>
                    <span className="text-xs text-bone-700">Click to add to skills</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {analysis.missing_keywords.map((k) => {
                      // Already saved on the resume: nothing to add or undo, so the chip is inert.
                      const present = savedSkillsLower.includes(k.toLowerCase());
                      const added = present || skillsLower.includes(k.toLowerCase());
                      return (
                        <button
                          key={k}
                          onClick={() => toggleKeyword(k)}
                          disabled={present}
                          title={present ? "Already in your skills" : undefined}
                          className={`chip transition ${
                            present ? "cursor-default opacity-60" : added ? "chip-strong" : "chip-accent hover:brightness-125"
                          }`}
                        >
                          {added ? <Check className="size-3" /> : <Plus className="size-3" />} {k}
                          {present && <span className="sr-only"> (already in your skills)</span>}
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              <section className="animate-rise">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-base font-semibold text-bone-50">
                    Suggested rewrites <span className="ml-1 font-sans text-sm text-bone-700">{analysis.rewrites.length}</span>
                  </h2>
                  {analysis.rewrites.length > 1 && (
                    <button onClick={acceptAll} className="btn btn-ghost btn-sm">
                      <CheckCheck className="size-4" /> Accept all
                    </button>
                  )}
                </div>

                {analysis.rewrites.length === 0 ? (
                  <div className="panel p-6 text-center text-sm text-bone-500">
                    No rewrites suggested. Your wording already holds up.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {analysis.rewrites.map((rw) => {
                      const state = decisions[rw.id];
                      // Accepted and already persisted: shown as "Saved", and Undo is hidden.
                      const saved = state === "accepted" && getTargetText(base, rw) === rw.improved;
                      return (
                        <article
                          key={rw.id}
                          className={`panel p-5 transition ${state === "dismissed" ? "opacity-45" : ""} ${
                            state === "accepted" ? "border-accent-500/40" : ""
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <p className="text-sm font-medium text-bone-100">{rewriteLabel(base, rw)}</p>
                            {state === "accepted" && (
                              <span className="chip chip-strong text-[0.65rem]">
                                <Check className="size-3" /> {saved ? "Saved" : "Accepted"}
                              </span>
                            )}
                          </div>

                          {rw.original && state !== "accepted" && (
                            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-bone-700 line-through decoration-accent-500/50">
                              {rw.original}
                            </p>
                          )}
                          <p className="mt-3 whitespace-pre-line border-l-2 border-accent-500 pl-3 text-sm leading-relaxed text-bone-100">
                            {rw.improved}
                          </p>
                          {rw.reason && (
                            <p className="mt-3 text-xs text-bone-500"><span className="font-medium text-bone-300">Why:</span> {rw.reason}</p>
                          )}

                          <div className="mt-4 flex gap-2">
                            {state ? (
                              !saved && (
                                <button onClick={() => decide(rw.id, undefined)} className="btn btn-quiet btn-sm">
                                  <RotateCcw className="size-3.5" /> Undo
                                </button>
                              )
                            ) : (
                              <>
                                <button onClick={() => decide(rw.id, "accepted")} className="btn btn-primary btn-sm">
                                  <Check className="size-3.5" /> Accept
                                </button>
                                <button onClick={() => decide(rw.id, "dismissed")} className="btn btn-ghost btn-sm">
                                  <X className="size-3.5" /> Dismiss
                                </button>
                              </>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}
        </div>

        {/* Right: live result */}
        {working && (
          <aside className="xl:col-span-3">
            <div className="lectern p-4 xl:sticky xl:top-20">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-sm font-medium text-bone-100">Preview with changes</p>
                <Link to={`/app/builder/${resumeId}`} className="text-xs text-bone-500 hover:text-bone-100">
                  <PenLine className="mr-1 inline size-3" /> Edit
                </Link>
              </div>
              <ScaledResume data={working} className="paper rounded-sm" />
              <p className="mt-3 text-center text-xs text-bone-700">
                Accepted rewrites and keywords appear here instantly. Save to keep them.
              </p>
            </div>
          </aside>
        )}
      </div>

      {blocker.state === "blocked" && (
        <DiscardChangesModal
          message={`You have ${pendingCount} unsaved ${pendingCount === 1 ? "change" : "changes"}. If you leave now, ${
            pendingCount === 1 ? "it" : "they"
          } will be lost. Use “Save to resume” to keep them.`}
          onStay={stayOnPage}
          onDiscard={discardAndLeave}
        />
      )}
      {confirmReanalyse && (
        <DiscardChangesModal
          title="Re-analyse and discard changes?"
          message={`A new analysis replaces every suggestion, so your ${pendingCount} unsaved ${
            pendingCount === 1 ? "change" : "changes"
          } will be lost. Use “Save to resume” first to keep them.`}
          stayLabel="Cancel"
          discardLabel="Discard and re-analyse"
          onStay={cancelReanalyse}
          onDiscard={analyse}
        />
      )}
    </div>
  );
};

export default Enhancer;
