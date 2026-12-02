/**
 * Resume editor (route /app/builder/:resumeId?step=<step id>).
 *
 * Left: the resume type (experienced / fresher) and a stepper through the
 * eight section forms in components/builder/forms. Fresher resumes put
 * education and projects first and relabel the summary and experience steps.
 * The open step is kept in the ?step= search parameter (so a reload keeps it);
 * Alt+Left / Alt+Right move between steps.
 * Right: a live, printable ResumePreview laid out at the PDF's page width and
 * scaled to fit. Below the lg breakpoint an Edit / Preview switch shows one
 * column at a time. The toolbar handles title, design panel, AI Enhancer,
 * public/private toggle, sharing, PDF download (lib/pdf.js), browser print and
 * saving.
 *
 * Saving: the page keeps the full resume in state and compares it with a
 * snapshot of the last saved copy to know whether there are unsaved changes
 * (see `snapshotOf` / `isDirty`). Changes are autosaved ~3 s after the last
 * edit (except while a new photo is waiting to be uploaded, which needs an
 * explicit Save); Ctrl/Cmd+S and the Save button save at once. Saves run one
 * at a time (`exclusive`). While there are unsaved changes, both a tab
 * close/reload (beforeunload) and an in-app navigation (React Router
 * `useBlocker`, confirmed with DiscardChangesModal) ask before discarding them.
 *
 * Conflicts: every save sends `expectedUpdatedAt` (the server's `updatedAt`
 * from the last load/save). If the resume was changed elsewhere meanwhile the
 * API answers 409; saving then pauses and a banner offers to reload the latest
 * version instead of silently overwriting it.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useBlocker, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Award,
  Briefcase,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  FileText,
  FolderGit2,
  GraduationCap,
  Loader2,
  Palette,
  PencilLine,
  Printer,
  RotateCw,
  Save,
  Share2,
  Sparkles,
  TriangleAlert,
  Trophy,
  User,
  Wrench,
} from "lucide-react";
import toast from "react-hot-toast";
import api, { errorMessage } from "../configs/api";
import PersonalInfoForm from "../components/builder/forms/PersonalInfoForm";
import ProfessionalSummaryForm from "../components/builder/forms/ProfessionalSummaryForm";
import ExperienceForm from "../components/builder/forms/ExperienceForm";
import EducationForm from "../components/builder/forms/EducationForm";
import ProjectForm from "../components/builder/forms/ProjectForm";
import SkillsForm from "../components/builder/forms/SkillsForm";
import CertificationForm from "../components/builder/forms/CertificationForm";
import AchievementsForm from "../components/builder/forms/AchievementsForm";
import LinksForm from "../components/builder/forms/LinksForm";
import ResumePreview from "../components/resume/ResumePreview";
import DesignPanel from "../components/builder/DesignPanel";
import Loader from "../components/ui/Loader";
import DiscardChangesModal from "../components/ui/DiscardChangesModal";
import { isFresher, normalizeResume, stripClientFields } from "../configs/resume";
import { BRAND, DEFAULT_TITLE } from "../configs/brand";
import { downloadResumePdf, pdfFileName } from "../lib/pdf";

// Stepper steps. `id` selects the form rendered below; it is not the resume field name.
const STEP = {
  personal: { id: "personal", name: "Personal", icon: User },
  summary: { id: "summary", name: "Summary", icon: FileText },
  experience: { id: "experience", name: "Experience", icon: Briefcase },
  education: { id: "education", name: "Education", icon: GraduationCap },
  projects: { id: "projects", name: "Projects", icon: FolderGit2 },
  skills: { id: "skills", name: "Skills", icon: Wrench },
  certification: { id: "certification", name: "Certifications", icon: Award },
  achievements: { id: "achievements", name: "Achievements", icon: Trophy },
};

// Step order for each resume type. Freshers lead with education and projects,
// and their summary/experience steps are named for what they usually contain.
const sectionsFor = (fresher) =>
  fresher
    ? [
        STEP.personal,
        { ...STEP.summary, name: "Objective" },
        STEP.education,
        STEP.projects,
        STEP.skills,
        { ...STEP.experience, name: "Internships" },
        STEP.certification,
        STEP.achievements,
      ]
    : [STEP.personal, STEP.summary, STEP.experience, STEP.education, STEP.projects, STEP.skills, STEP.certification, STEP.achievements];

// Rough "is this step done?" check behind the stepper's tick marks.
const has = (text) => typeof text === "string" && text.trim() !== "";
const stepComplete = (id, r) => {
  switch (id) {
    case "personal":
      return has(r.personal_info.full_name) && has(r.personal_info.email);
    case "summary":
      return r.professional_summary.trim().split(/\s+/).filter(Boolean).length >= 10;
    case "experience":
      return r.experience.some((e) => has(e.company) && has(e.position));
    case "education":
      return r.education.some((e) => has(e.institution));
    case "projects":
      return r.project.some((p) => has(p.name) && has(p.description));
    case "skills":
      return r.skills.length >= 3;
    case "certification":
      return r.certification.some((c) => has(c.certificate_name));
    case "achievements":
      return r.achievements.some(has);
    default:
      return false;
  }
};

const RESUME_TYPES = [
  { id: "standard", label: "Experienced" },
  { id: "fresher", label: "Fresher / student" },
];

const AUTOSAVE_DELAY = 3000; // ms after the last edit
const LIST_SECTIONS = ["experience", "education", "project", "certification", "links"];
// Photo upload problems that leave the rest of the resume saveable: too large,
// wrong type, the upload service failing, or uploads not configured.
const PHOTO_ERRORS = new Set([413, 415, 502, 503]);

// Serialised copy of the resume used for dirty-tracking. A newly picked photo
// is a File, which JSON.stringify turns into "{}"; replacing it with a
// "__file__" marker makes a new, unsaved photo register as a change.
const snapshotOf = (data) =>
  JSON.stringify({ ...data, personal_info: { ...data.personal_info, image: typeof data.personal_info.image === "string" ? data.personal_info.image : "__file__" } });

const isFile = (image) => Boolean(image) && typeof image === "object";

// What is sent to PUT /api/resumes/update: everything the builder edits, minus
// fields it never changes (sending the copy loaded earlier would undo a folder
// move or visibility change made meanwhile), a not-yet-uploaded photo (sent as
// a file instead) and the client-only list uids.
const toPayload = (resume) => {
  // eslint-disable-next-line no-unused-vars -- these fields are dropped on purpose
  const { _id, userId, folderId, public: isPublic, updatedAt, createdAt, __v, ...rest } = resume;
  const payload = { ...rest, personal_info: { ...resume.personal_info } };
  if (isFile(payload.personal_info.image) || payload.personal_info.image === null) delete payload.personal_info.image;
  for (const key of LIST_SECTIONS) payload[key] = stripClientFields(payload[key]);
  return payload;
};

// Server ids of entries created by a save, keyed by the uid of the entry sent.
// The server keeps the order it was sent, only dropping links without a usable
// URL, so entries are matched by position (links by label and URL).
const serverIdsByUid = (sent, server) => {
  const ids = new Map();
  for (const key of LIST_SECTIONS) {
    const mine = sent[key] || [];
    const theirs = server[key] || [];
    if (key === "links") {
      let j = 0;
      for (const item of mine) {
        const match = theirs[j];
        if (match && match.label === item.label && match.url === item.url) {
          if (match._id) ids.set(item.uid, match._id);
          j += 1;
        }
      }
    } else if (mine.length === theirs.length) {
      mine.forEach((item, i) => theirs[i]?._id && ids.set(item.uid, theirs[i]._id));
    }
  }
  return ids;
};

// Copy of `resume` whose new list entries carry the server ids from `ids`.
const withServerIds = (resume, ids) => {
  if (!ids.size) return resume;
  const next = { ...resume };
  for (const key of LIST_SECTIONS) {
    next[key] = (resume[key] || []).map((item) => (!item._id && ids.has(item.uid) ? { ...item, _id: ids.get(item.uid) } : item));
  }
  return next;
};

// Alt+Left/Right in a text field is "word jump" on macOS, so steps don't take it there.
const IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const isTextField = (el) => el instanceof HTMLElement && (el.isContentEditable || el.matches("input, textarea, select"));

const ResumeBuilder = () => {
  const { resumeId } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [resumeData, setResumeData] = useState(null); // working copy being edited
  const [savedSnapshot, setSavedSnapshot] = useState(""); // snapshotOf(last saved copy)
  const [downloading, setDownloading] = useState(false);
  const [removeBackground, setRemoveBackground] = useState(false); // ask the API to strip the photo background on upload
  const [designOpen, setDesignOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [visibilityBusy, setVisibilityBusy] = useState(false);
  const [enhancing, setEnhancing] = useState(false); // saving before opening the Enhancer
  const [conflict, setConflict] = useState(false); // the server copy changed elsewhere (409)
  const [mobilePane, setMobilePane] = useState("edit"); // which column shows below lg
  const [pageCount, setPageCount] = useState(0);

  // Latest values for async code (saves, AI results) that must not act on a
  // stale render's copy.
  const dataRef = useRef(null);
  const baselineRef = useRef("");
  const updatedAtRef = useRef(null); // server `updatedAt` of the copy we last loaded/saved
  const removeBackgroundRef = useRef(false);
  const conflictRef = useRef(false);
  const failedSnapshotRef = useRef(null); // a state whose save failed: autosave won't retry it unchanged
  const inflightRef = useRef(null); // the running save / visibility change, if any
  // Set right before a navigation that follows a successful save (openEnhancer),
  // which the blocker would otherwise catch using the pre-save `isDirty`.
  const allowLeaveRef = useRef(false);
  const editorRef = useRef(null);
  const columnsRef = useRef(null);

  useLayoutEffect(() => {
    dataRef.current = resumeData;
  }, [resumeData]);
  useLayoutEffect(() => {
    removeBackgroundRef.current = removeBackground;
  }, [removeBackground]);

  const isDirty = useMemo(
    () => resumeData !== null && snapshotOf(resumeData) !== savedSnapshot,
    [resumeData, savedSnapshot],
  );

  const setBaseline = useCallback((snapshot) => {
    baselineRef.current = snapshot;
    setSavedSnapshot(snapshot);
  }, []);

  const markConflict = useCallback((value) => {
    conflictRef.current = value;
    setConflict(value);
  }, []);

  // Adopt a resume returned by the API as both the working copy and the new
  // "saved" baseline, which clears the unsaved-changes indicator.
  const applyServerResume = useCallback(
    (resume) => {
      // eslint-disable-next-line no-unused-vars -- server bookkeeping, not resume content
      const { updatedAt, createdAt, __v, ...content } = resume;
      updatedAtRef.current = updatedAt ?? null;
      const normalized = normalizeResume(content);
      dataRef.current = normalized;
      failedSnapshotRef.current = null;
      setResumeData(normalized);
      setBaseline(snapshotOf(normalized));
      document.title = `${normalized.title} · ${BRAND.name}`;
    },
    [setBaseline],
  );

  // Load the resume; if it can't be fetched (not found / not the owner), go
  // back to the workspace. The cleanup restores the default tab title.
  useEffect(() => {
    let cancelled = false; // the user left (or switched resume) before the request finished
    const load = async () => {
      try {
        const { data } = await api.get("/api/resumes/get/" + resumeId);
        if (!cancelled) applyServerResume(data.resume);
      } catch (error) {
        if (cancelled) return;
        toast.error(errorMessage(error));
        navigate("/app");
      }
    };
    load();
    return () => {
      cancelled = true;
      document.title = DEFAULT_TITLE;
    };
  }, [resumeId, navigate, applyServerResume]);

  // Shallow-merge top-level fields into the working copy (forms pass e.g. { experience: [...] }).
  const update = useCallback((patch) => setResumeData((prev) => ({ ...prev, ...patch })), []);

  // Run `task` (a save or a visibility change) once nothing else is running,
  // so two requests never race each other's `expectedUpdatedAt`.
  const exclusive = useCallback(async (task) => {
    while (inflightRef.current) await inflightRef.current;
    const running = task();
    inflightRef.current = running;
    try {
      return await running;
    } finally {
      if (inflightRef.current === running) inflightRef.current = null;
    }
  }, []);

  /**
   * Save the latest working copy. Sent as multipart form data so a newly
   * picked photo can travel as a file (the JSON omits it; it is appended as
   * "image"). Waits for a save already in flight, then saves whatever is
   * still unsaved. Resolves to true when the edits it sent were saved.
   *   announce — show a "Resume saved" toast (the Save button only; Ctrl+S and autosave are silent)
   *   auto     — an autosave: a blank title is left alone (the server stores the default name)
   * A photo the server can't take never blocks the text: the save is retried
   * without it and the problem is shown in a toast.
   */
  const saveResume = useCallback(
    ({ announce = false, auto = false } = {}) =>
      exclusive(async () => {
        let current = dataRef.current;
        if (!current || conflictRef.current) return false;
        if (snapshotOf(current) === baselineRef.current) return true;

        // Never store a blank title: an explicit save shows the default name
        // in the title input straight away.
        if (!auto && !current.title.trim()) {
          current = { ...current, title: "Untitled Resume" };
          setResumeData((prev) => ({ ...prev, title: "Untitled Resume" }));
        }
        const sent = current;
        const sentSnapshot = snapshotOf(sent);
        const sentImage = sent.personal_info.image;
        const file = isFile(sentImage) ? sentImage : null;

        const put = async (withFile) => {
          const formData = new FormData();
          formData.append("resumeId", resumeId);
          formData.append("resumeData", JSON.stringify(toPayload(sent)));
          if (updatedAtRef.current) formData.append("expectedUpdatedAt", updatedAtRef.current);
          if (withFile) {
            if (removeBackgroundRef.current) formData.append("removeBackground", "yes");
            formData.append("image", withFile);
          }
          return (await api.put("/api/resumes/update", formData)).data;
        };

        setSaving(true);
        try {
          let response;
          let photoError = null; // why the photo couldn't be uploaded (the text was saved without it)
          try {
            response = await put(file);
          } catch (error) {
            if (!file || !PHOTO_ERRORS.has(error?.response?.status)) throw error;
            photoError = errorMessage(error);
            response = await put(null);
          }
          const server = response.resume;
          if (server?.updatedAt) updatedAtRef.current = server.updatedAt;

          // A photo that wasn't uploaded (error, or a `warning` from the API)
          // is dropped rather than kept pending — a pending photo pauses
          // autosave — and the stored photo stays. The toast says so.
          const savedImage = server?.personal_info?.image ?? "";

          // The copy we sent (plus new entry ids and the stored photo URL) is
          // the new baseline. The editor's own copy is kept rather than
          // replaced by the server's, so edits made while the request ran —
          // and blank entries the user just added — survive.
          const ids = server ? serverIdsByUid(sent, server) : new Map();
          const baseline = withServerIds(
            { ...sent, personal_info: { ...sent.personal_info, image: file ? savedImage : sentImage } },
            ids,
          );
          setBaseline(snapshotOf(baseline));
          document.title = `${server?.title || sent.title} · ${BRAND.name}`;
          failedSnapshotRef.current = null;
          setResumeData((prev) => {
            const next = withServerIds(prev, ids);
            // Only touch the photo if it wasn't changed again during the save.
            if (!file || prev.personal_info.image !== sentImage) return next;
            return { ...next, personal_info: { ...next.personal_info, image: savedImage } };
          });
          if (file) setRemoveBackground(false); // background removal applied to that photo only

          if (photoError) {
            toast.error(`${photoError} Your other changes were saved.`, { id: "resume-photo", duration: 8000 });
          } else if (response.warning) {
            toast(response.warning, { id: "resume-photo", duration: 8000, icon: <TriangleAlert className="size-4 text-accent-300" /> });
          }
          if (announce) toast.success("Resume saved", { id: "resume-save" });
          return true;
        } catch (error) {
          if (error?.response?.status === 409) {
            markConflict(true);
            toast.dismiss("resume-save");
          } else {
            failedSnapshotRef.current = sentSnapshot;
            toast.error(errorMessage(error), { id: "resume-save" });
          }
          return false;
        } finally {
          setSaving(false);
        }
      }),
    [exclusive, resumeId, setBaseline, markConflict],
  );

  // After a 409: load the server's copy, dropping local edits (after confirming).
  const reloadLatest = async () => {
    if (isDirty && !window.confirm("Load the latest saved version? Your unsaved edits in this tab will be lost.")) return;
    try {
      const { data } = await api.get("/api/resumes/get/" + resumeId);
      applyServerResume(data.resume);
      markConflict(false);
      toast.success("Loaded the latest version", { id: "resume-save" });
    } catch (error) {
      toast.error(errorMessage(error), { id: "resume-save" });
    }
  };

  // Autosave a few seconds after the last edit. Skipped while a new photo is
  // waiting (uploading takes a while and may need the background option set),
  // after a conflict, and for a state whose save just failed (until it changes).
  const photoPending = isFile(resumeData?.personal_info?.image);
  useEffect(() => {
    if (!isDirty || conflict || photoPending || visibilityBusy) return;
    if (failedSnapshotRef.current && snapshotOf(resumeData) === failedSnapshotRef.current) return;
    const timer = setTimeout(() => saveResume({ auto: true }), AUTOSAVE_DELAY);
    return () => clearTimeout(timer);
  }, [resumeData, isDirty, conflict, photoPending, visibilityBusy, saveResume]);

  // ── Steps ──
  const fresher = isFresher(resumeData);
  const SECTIONS = sectionsFor(fresher);
  // The active step is tracked by id, so switching the resume type (which
  // reorders the steps) keeps the same form open.
  const activeSectionId = searchParams.get("step") || "personal";
  const activeSectionIndex = Math.max(0, SECTIONS.findIndex((s) => s.id === activeSectionId));
  const activeSection = SECTIONS[activeSectionIndex];
  const goToStep = (index) => {
    const id = SECTIONS[Math.min(Math.max(index, 0), SECTIONS.length - 1)].id;
    if (id === activeSection.id) return;
    // replace: stepping through the form shouldn't fill the Back button's history.
    setSearchParams(
      (params) => {
        const next = new URLSearchParams(params);
        next.set("step", id);
        return next;
      },
      { replace: true },
    );
  };

  // A new step starts at its top: bring the editor's top edge back into view
  // if it was scrolled past (e.g. after "Next" at the bottom of a long form).
  const firstStepRef = useRef(true);
  useEffect(() => {
    if (firstStepRef.current) {
      firstStepRef.current = false;
      return;
    }
    const editor = editorRef.current;
    if (editor && editor.getBoundingClientRect().top < 64) editor.scrollIntoView({ block: "start" });
  }, [activeSectionId]);

  // Keyboard: Ctrl/Cmd+S saves instead of opening the browser's "Save page"
  // dialog (e.code, so it works on any keyboard layout); Alt+Left/Right switch steps.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.code === "KeyS") {
        e.preventDefault();
        saveResume();
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        if (!dataRef.current || designOpen || (IS_MAC && isTextField(e.target))) return;
        e.preventDefault(); // otherwise the browser goes Back / Forward
        goToStep(activeSectionIndex + (e.key === "ArrowLeft" ? -1 : 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // While there are unsaved edits, make the browser confirm before a reload,
  // tab close or external navigation. Setting returnValue as well as calling
  // preventDefault covers browsers that still rely on the legacy API.
  useEffect(() => {
    if (!isDirty) return;
    const onUnload = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, [isDirty]);

  // In-app navigation (links, back/forward, navigate()) never fires
  // beforeunload, so hold it back while dirty and ask via DiscardChangesModal.
  // Changing ?step= keeps the pathname and is never blocked.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      isDirty && !allowLeaveRef.current && currentLocation.pathname !== nextLocation.pathname,
  );
  const stayOnPage = useCallback(() => blocker.reset?.(), [blocker]);
  const discardAndLeave = useCallback(() => blocker.proceed?.(), [blocker]);

  // If the edits get saved while the dialog is open (e.g. autosave or Ctrl+S),
  // nothing is at risk any more, so let the held-back navigation through.
  useEffect(() => {
    if (blocker.state === "blocked" && !isDirty) blocker.proceed();
  }, [blocker, isDirty]);

  // Visibility is saved immediately and on its own (only `public` is sent, and
  // the full save never sends it), so other unsaved edits stay unsaved.
  // Patching the snapshot too keeps the toggle from registering as a change.
  const toggleVisibility = () => {
    if (visibilityBusy) return;
    setVisibilityBusy(true);
    exclusive(async () => {
      const next = !dataRef.current.public;
      try {
        const { data } = await api.put("/api/resumes/update", { resumeId, resumeData: { public: next } });
        if (data?.resume?.updatedAt) updatedAtRef.current = data.resume.updatedAt;
        update({ public: next });
        setBaseline(JSON.stringify({ ...JSON.parse(baselineRef.current), public: next }));
        toast.success(next ? "Resume is now public" : "Resume is now private");
      } catch (error) {
        toast.error(errorMessage(error));
      } finally {
        setVisibilityBusy(false);
      }
    });
  };

  // Share the public link: the native share sheet where the browser has one
  // (mostly mobile), otherwise copy it — falling back to showing it in a toast
  // if the clipboard is unavailable.
  const shareResume = async () => {
    const url = `${window.location.origin}/view/${resumeId}`;
    if (navigator.share) {
      // Rejects when the user dismisses the sheet; nothing to report then.
      await navigator.share({ url, title: resumeData.title }).catch(() => {});
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Public link copied");
    } catch {
      toast(url);
    }
  };

  // The Enhancer analyses the server copy, so save pending edits first — also
  // waiting for a save that is already running — and stay here if that fails.
  // After a successful save the edits are safe, so this navigation is exempt
  // from the unsaved-changes blocker.
  const openEnhancer = async () => {
    if (enhancing) return;
    if (isDirty || inflightRef.current) {
      setEnhancing(true);
      const saved = await saveResume();
      setEnhancing(false);
      if (!saved) return;
      allowLeaveRef.current = true;
    }
    navigate(`/app/enhance/${resumeId}`);
  };

  // One-click PDF of the live preview, named after the person ("Jane_Doe_Resume.pdf").
  const downloadPdf = async () => {
    const preview = document.getElementById("resume-preview");
    if (!preview || downloading) return;
    setDownloading(true);
    try {
      await downloadResumePdf(preview, pdfFileName(resumeData));
      toast.success("PDF downloaded");
    } catch (error) {
      console.error(error);
      toast.error("Couldn't create the PDF. Try Print → Save as PDF instead.");
    } finally {
      setDownloading(false);
    }
  };

  // Below lg only one column shows; switching brings its top into view.
  const showPane = (pane) => {
    setMobilePane(pane);
    const columns = columnsRef.current;
    if (columns && columns.getBoundingClientRect().top < 0) columns.scrollIntoView({ block: "start" });
  };

  if (!resumeData) return <Loader label="Loading resume" />;

  // Every section form takes the same { data, onChange, read } contract for one resume field.
  // onChange accepts a new value or an updater `(current) => next`; the updater
  // form lets async work (AI Enhance, Undo) patch the latest value instead of
  // overwriting edits made while it was running. read() returns the latest value.
  const sectionProps = (key) => ({
    data: resumeData[key],
    onChange: (value) =>
      setResumeData((prev) => ({ ...prev, [key]: typeof value === "function" ? value(prev[key]) : value })),
    read: () => dataRef.current?.[key],
  });

  const statusText = saving
    ? "Saving…"
    : conflict
      ? "Not saved — changed elsewhere"
      : isDirty
        ? photoPending
          ? "● Unsaved changes (new photo)"
          : "● Unsaved changes"
        : "All changes saved";

  return (
    <div className="mx-auto max-w-[1500px] px-5 py-6 md:px-8">
      {/* Toolbar */}
      <div className="panel mb-6 flex flex-wrap items-center gap-3 px-4 py-3 print:hidden">
        <Link to="/app" className="btn btn-quiet btn-sm" aria-label="Back to workspace">
          <ArrowLeft className="size-4" /> <span className="max-sm:hidden">Workspace</span>
        </Link>
        <span className="h-6 w-px bg-ink-700 max-sm:hidden" />
        <input
          value={resumeData.title}
          onChange={(e) => update({ title: e.target.value })}
          maxLength={120}
          className="min-w-0 flex-1 rounded bg-transparent px-2 py-1 text-[0.95rem] font-medium text-bone-50 outline-none hover:bg-ink-800 focus:bg-ink-800 focus-visible:ring-2 focus-visible:ring-accent-500/70"
          aria-label="Resume title"
        />
        <span role="status" className={`text-xs ${isDirty || conflict ? "text-accent-400" : "text-bone-700"}`}>
          {statusText}
        </span>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setDesignOpen(true)} className="btn btn-ghost btn-sm">
            <Palette className="size-4" /> Design
          </button>
          <button
            type="button"
            onClick={openEnhancer}
            disabled={enhancing}
            className="btn btn-sm text-accent-300 ring-1 ring-accent-500/40 bg-accent-500/10 hover:bg-accent-500/20"
          >
            {enhancing ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} Enhance with AI
          </button>
          <button
            type="button"
            onClick={toggleVisibility}
            disabled={visibilityBusy}
            aria-busy={visibilityBusy}
            className="btn btn-ghost btn-sm"
            title="Toggle public link"
          >
            {visibilityBusy ? (
              <Loader2 className="size-4 animate-spin" />
            ) : resumeData.public ? (
              <Eye className="size-4" />
            ) : (
              <EyeOff className="size-4" />
            )}
            {resumeData.public ? "Public" : "Private"}
          </button>
          {resumeData.public && (
            <button type="button" onClick={shareResume} className="btn btn-ghost btn-sm">
              <Share2 className="size-4" /> Share
            </button>
          )}
          <button type="button" onClick={downloadPdf} disabled={downloading} className="btn btn-ghost btn-sm" title="Download a PDF with clickable links">
            {downloading ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />} Download PDF
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="btn btn-ghost btn-sm"
            title="Print, or choose “Save as PDF” for a text-based PDF that applicant-tracking systems can read"
            aria-label="Print"
          >
            <Printer className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => saveResume({ announce: true })}
            disabled={saving || !isDirty || conflict}
            className="btn btn-primary btn-sm"
            title="Save (Ctrl+S) — changes are also saved automatically"
          >
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} Save
          </button>
        </div>
      </div>

      {conflict && (
        <div role="alert" className="panel mb-6 flex flex-wrap items-center gap-3 border-accent-500/60 px-4 py-3 text-sm print:hidden">
          <TriangleAlert className="size-4 shrink-0 text-accent-400" />
          <p className="min-w-0 flex-1 text-bone-100">
            <span className="font-medium">This resume was changed elsewhere</span> (another tab or device). Saving is paused
            so neither version is overwritten. Reload to get the latest version — unsaved edits in this tab will be lost.
          </p>
          <button type="button" onClick={reloadLatest} className="btn btn-primary btn-sm">
            <RotateCw className="size-4" /> Reload
          </button>
        </div>
      )}

      {/* Below lg the columns stack; this switch shows one at a time so the
          preview is a tap away instead of below the whole editor. */}
      <div
        role="group"
        aria-label="Show"
        className="sticky top-16 z-30 mb-4 grid grid-cols-2 rounded-md border border-ink-600 bg-ink-950/95 p-0.5 backdrop-blur lg:hidden print:hidden"
      >
        {[
          { id: "edit", label: "Edit", icon: PencilLine },
          { id: "preview", label: "Preview", icon: Eye },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={mobilePane === id}
            onClick={() => showPane(id)}
            className={`flex items-center justify-center gap-1.5 rounded py-1.5 text-sm font-medium transition-colors ${
              mobilePane === id ? "bg-ink-700 text-bone-50" : "text-bone-500 hover:text-bone-100"
            }`}
          >
            <Icon className="size-4" /> {label}
          </button>
        ))}
      </div>

      {/* min-w-0 on both columns: grid items default to min-width: auto, so the
          section tab bar's full width would otherwise widen the column (and the
          page) on phones instead of scrolling inside its panel. */}
      <div ref={columnsRef} className="grid scroll-mt-32 gap-8 lg:grid-cols-12">
        {/* Editor */}
        <div className={`min-w-0 lg:col-span-5 print:hidden ${mobilePane === "preview" ? "max-lg:hidden" : ""}`}>
          <div ref={editorRef} className="panel scroll-mt-32 overflow-hidden lg:scroll-mt-20">
            {/* Resume type: changes the step order and wording (saved with the resume) */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-700 px-4 py-3">
              <span className="text-xs font-medium text-bone-500">Resume type</span>
              <div role="radiogroup" aria-label="Resume type" className="grid grid-cols-2 rounded-md border border-ink-600 bg-ink-950 p-0.5">
                {RESUME_TYPES.map((type) => {
                  const selected = resumeData.resume_type === type.id;
                  return (
                    <button
                      key={type.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => update({ resume_type: type.id })}
                      className={`rounded px-3 py-1 text-xs font-medium transition-colors ${
                        selected ? "bg-ink-700 text-bone-50" : "text-bone-500 hover:text-bone-100"
                      }`}
                    >
                      {type.label}
                    </button>
                  );
                })}
              </div>
              {fresher && resumeData.template !== "graduate" && (
                <p className="w-full text-xs text-bone-500">
                  Tip: the <span className="text-bone-300">Graduate</span> template is designed for freshers —{" "}
                  <button type="button" onClick={() => update({ template: "graduate" })} className="text-accent-300 underline-offset-2 hover:underline">
                    use it
                  </button>
                  .
                </p>
              )}
            </div>

            {/* Section stepper (a tick marks steps that look filled in) */}
            <nav aria-label="Resume sections" className="relative border-b border-ink-700">
              <div className="flex overflow-x-auto">
                {SECTIONS.map((section, i) => {
                  const Icon = section.icon;
                  const isActive = i === activeSectionIndex;
                  const done = stepComplete(section.id, resumeData);
                  return (
                    <button
                      key={section.id}
                      type="button"
                      onClick={() => goToStep(i)}
                      aria-current={isActive ? "step" : undefined}
                      className={`group relative flex min-w-[4.25rem] flex-1 flex-col items-center gap-1 px-1 py-3 transition-colors ${
                        isActive ? "bg-ink-800 text-bone-50" : "text-bone-500 hover:text-bone-100"
                      }`}
                      title={section.name}
                    >
                      <Icon className="size-4" />
                      <span className="text-[0.65rem]">{section.name}</span>
                      {done && (
                        <>
                          <Check className="absolute right-1.5 top-1.5 size-3 text-accent-400" aria-hidden="true" />
                          <span className="sr-only"> (filled in)</span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
              <div
                className="absolute bottom-0 left-0 h-0.5 bg-accent-500 transition-all duration-500"
                style={{ width: `${((activeSectionIndex + 1) * 100) / SECTIONS.length}%` }}
              />
            </nav>

            <div className="p-6">
              {activeSection.id === "personal" && (
                <div className="space-y-6">
                  <PersonalInfoForm
                    {...sectionProps("personal_info")}
                    removeBackground={removeBackground}
                    setRemoveBackground={setRemoveBackground}
                  />
                  <LinksForm {...sectionProps("links")} />
                </div>
              )}
              {activeSection.id === "summary" && <ProfessionalSummaryForm {...sectionProps("professional_summary")} fresher={fresher} />}
              {activeSection.id === "experience" && <ExperienceForm {...sectionProps("experience")} fresher={fresher} />}
              {activeSection.id === "education" && <EducationForm {...sectionProps("education")} fresher={fresher} />}
              {activeSection.id === "projects" && <ProjectForm {...sectionProps("project")} />}
              {activeSection.id === "skills" && <SkillsForm {...sectionProps("skills")} />}
              {activeSection.id === "certification" && <CertificationForm {...sectionProps("certification")} />}
              {activeSection.id === "achievements" && <AchievementsForm {...sectionProps("achievements")} fresher={fresher} />}
            </div>

            <div className="flex items-center justify-between border-t border-ink-700 px-6 py-4">
              <button
                type="button"
                onClick={() => goToStep(activeSectionIndex - 1)}
                disabled={activeSectionIndex === 0}
                className="btn btn-quiet btn-sm"
                title="Previous step (Alt+←)"
              >
                <ChevronLeft className="size-4" /> Previous
              </button>
              <span className="text-xs text-bone-700">
                {activeSectionIndex + 1} / {SECTIONS.length}
              </span>
              {activeSectionIndex < SECTIONS.length - 1 ? (
                <button type="button" onClick={() => goToStep(activeSectionIndex + 1)} className="btn btn-ghost btn-sm" title="Next step (Alt+→)">
                  Next <ChevronRight className="size-4" />
                </button>
              ) : (
                <button type="button" onClick={openEnhancer} disabled={enhancing} className="btn btn-primary btn-sm">
                  {enhancing ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} Enhance
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Preview — hidden on small screens while editing, but never for print. */}
        <div className={`min-w-0 lg:col-span-7 ${mobilePane === "edit" ? "max-lg:[@media_screen]:hidden" : ""}`}>
          <div className="lectern p-4 sm:p-6 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto print:static print:max-h-none print:overflow-visible print:border-0 print:p-0">
            <div className="mb-4 flex items-center justify-between gap-3 print:hidden">
              <p className="flex items-center gap-2 text-sm font-medium text-bone-100">
                Live preview
                {pageCount > 0 && (
                  <span className="chip" title="Pages in the downloaded PDF">
                    {pageCount} {pageCount === 1 ? "page" : "pages"}
                  </span>
                )}
              </p>
              <button type="button" onClick={() => setDesignOpen(true)} className="text-xs text-bone-500 hover:text-bone-100">
                Change design →
              </button>
            </div>
            <ResumePreview
              data={resumeData}
              template={resumeData.template}
              accentColor={resumeData.accent_color}
              fontFamily={resumeData.font_family}
              onPageCount={setPageCount}
            />
          </div>
        </div>
      </div>

      {designOpen && (
        <DesignPanel data={resumeData} onChange={update} onClose={() => setDesignOpen(false)} />
      )}

      {blocker.state === "blocked" && <DiscardChangesModal onStay={stayOnPage} onDiscard={discardAndLeave} />}
    </div>
  );
};

export default ResumeBuilder;
