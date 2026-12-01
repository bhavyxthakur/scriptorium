/**
 * Resume editor (route /app/builder/:resumeId).
 *
 * Left: the resume type (experienced / fresher) and a stepper through the
 * eight section forms in components/builder/forms. Fresher resumes put
 * education and projects first and relabel the summary and experience steps.
 * Right: a live, printable ResumePreview. The toolbar handles title, design
 * panel, AI Enhancer, public/private toggle, sharing, PDF download (lib/pdf.js),
 * browser print and saving.
 *
 * Edits stay local until saved: the page keeps the full resume in state and
 * compares it with a snapshot of the last server copy to know whether there
 * are unsaved changes (see `snapshotOf` / `isDirty`). While there are, both a
 * tab close/reload (beforeunload) and an in-app navigation (React Router
 * `useBlocker`, confirmed with DiscardChangesModal) ask before discarding them.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useBlocker, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Award,
  Briefcase,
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
  Printer,
  Save,
  Share2,
  Sparkles,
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
import { isFresher, normalizeResume } from "../configs/resume";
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

const RESUME_TYPES = [
  { id: "standard", label: "Experienced" },
  { id: "fresher", label: "Fresher / student" },
];

// Serialised copy of the resume used for dirty-tracking. A newly picked photo
// is a File, which JSON.stringify turns into "{}"; replacing it with a
// "__file__" marker makes a new, unsaved photo register as a change.
const snapshotOf = (data) =>
  JSON.stringify({ ...data, personal_info: { ...data.personal_info, image: typeof data.personal_info.image === "string" ? data.personal_info.image : "__file__" } });

const ResumeBuilder = () => {
  const { resumeId } = useParams();
  const navigate = useNavigate();

  const [resumeData, setResumeData] = useState(null); // working copy being edited
  const [savedSnapshot, setSavedSnapshot] = useState(""); // snapshotOf(last server copy)
  // The active step is tracked by id, so switching the resume type (which
  // reorders the steps) keeps the same form open.
  const [activeSectionId, setActiveSectionId] = useState("personal");
  const [downloading, setDownloading] = useState(false);
  const [removeBackground, setRemoveBackground] = useState(false); // ask the API to strip the photo background on upload
  const [designOpen, setDesignOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  // Synchronous twin of `saving`: two Ctrl+S presses can land before React
  // re-renders, and both would otherwise see saving === false.
  const savingRef = useRef(false);
  // Set right before a navigation that follows a successful save (openEnhancer),
  // which the blocker would otherwise catch using the pre-save `isDirty`.
  const allowLeaveRef = useRef(false);

  const isDirty = useMemo(
    () => resumeData !== null && snapshotOf(resumeData) !== savedSnapshot,
    [resumeData, savedSnapshot],
  );

  // Adopt a resume returned by the API as both the working copy and the new
  // "saved" baseline, which clears the unsaved-changes indicator.
  const applyServerResume = (resume) => {
    const normalized = normalizeResume(resume);
    setResumeData(normalized);
    setSavedSnapshot(snapshotOf(normalized));
    document.title = `${normalized.title} · ${BRAND.name}`;
  };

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
  }, [resumeId, navigate]);

  // Shallow-merge top-level fields into the working copy (forms pass e.g. { experience: [...] }).
  const update = (patch) => setResumeData((prev) => ({ ...prev, ...patch }));

  // Save the working copy. Sent as multipart form data so a newly picked photo
  // can travel as a file: the JSON body omits it and it is appended as "image".
  // Resolves to true on success so callers (e.g. openEnhancer) can wait on it.
  // Does nothing (resolves false) when there is nothing to save or a save is
  // already in flight — this guards both the Save button and Ctrl+S.
  const saveResume = useCallback(async () => {
    if (!resumeData || !isDirty || savingRef.current) return false;
    savingRef.current = true;
    setSaving(true);
    // Never store a blank title: trim it and fall back to the default name,
    // showing the result in the title input straight away.
    const title = resumeData.title.trim() || "Untitled Resume";
    if (title !== resumeData.title) setResumeData((prev) => ({ ...prev, title }));
    const sent = { ...resumeData, title };
    const sentSnapshot = snapshotOf(sent);
    try {
      const payload = structuredClone({ ...sent, personal_info: { ...resumeData.personal_info } });
      // The builder never edits these; sending the copy loaded earlier would undo a
      // folder move made in another tab (or fail once that folder is deleted).
      delete payload._id;
      delete payload.userId;
      delete payload.folderId;
      const image = resumeData.personal_info.image;
      if (typeof image === "object") delete payload.personal_info.image;

      const formData = new FormData();
      formData.append("resumeId", resumeId);
      formData.append("resumeData", JSON.stringify(payload));
      if (removeBackground) formData.append("removeBackground", "yes");
      if (image && typeof image === "object") formData.append("image", image);

      const { data } = await api.put("/api/resumes/update", formData);
      // The server's copy (with the uploaded image URL) becomes the new baseline.
      // If the user kept editing while the request ran (a photo upload takes
      // seconds), keep those edits and only take the new photo URL.
      const server = normalizeResume(data.resume);
      setSavedSnapshot(snapshotOf(server));
      document.title = `${server.title} · ${BRAND.name}`;
      setResumeData((prev) => {
        if (snapshotOf(prev) === sentSnapshot && prev.personal_info.image === image) return server;
        const keptImage = prev.personal_info.image === image ? server.personal_info.image : prev.personal_info.image;
        return { ...prev, personal_info: { ...prev.personal_info, image: keptImage } };
      });
      // Background removal applied to the photo just uploaded; the next one starts unticked.
      setRemoveBackground(false);
      toast.success("Resume saved");
      return true;
    } catch (error) {
      toast.error(errorMessage(error));
      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [resumeData, resumeId, removeBackground, isDirty]);

  // Ctrl/Cmd + S saves instead of opening the browser's "Save page" dialog.
  // Re-bound whenever saveResume changes so it always saves the latest edits.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveResume();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [saveResume]);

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
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      isDirty && !allowLeaveRef.current && currentLocation.pathname !== nextLocation.pathname,
  );
  const stayOnPage = useCallback(() => blocker.reset?.(), [blocker]);
  const discardAndLeave = useCallback(() => blocker.proceed?.(), [blocker]);

  // If the edits get saved while the dialog is open (e.g. Ctrl+S), nothing is
  // at risk any more, so let the held-back navigation through.
  useEffect(() => {
    if (blocker.state === "blocked" && !isDirty) blocker.proceed();
  }, [blocker, isDirty]);

  // Visibility is saved immediately and on its own (only `public` is sent), so
  // other unsaved edits stay unsaved. Patching the snapshot too keeps the
  // toggle itself from registering as an unsaved change.
  const toggleVisibility = async () => {
    const next = !resumeData.public;
    try {
      await api.put("/api/resumes/update", { resumeId, resumeData: { public: next } });
      update({ public: next });
      setSavedSnapshot((snap) => JSON.stringify({ ...JSON.parse(snap), public: next }));
      toast.success(next ? "Resume is now public" : "Resume is now private");
    } catch (error) {
      toast.error(errorMessage(error));
    }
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

  // The Enhancer analyses the server copy, so save pending edits first and
  // stay here if that save fails. After a successful save the edits are safe,
  // so this navigation is exempt from the unsaved-changes blocker.
  const openEnhancer = async () => {
    if (isDirty) {
      if (!(await saveResume())) return;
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

  if (!resumeData) return <Loader label="Loading resume" />;

  const fresher = isFresher(resumeData);
  const SECTIONS = sectionsFor(fresher);
  const activeSectionIndex = Math.max(0, SECTIONS.findIndex((s) => s.id === activeSectionId));
  const activeSection = SECTIONS[activeSectionIndex];
  const goToStep = (index) => setActiveSectionId(SECTIONS[Math.min(Math.max(index, 0), SECTIONS.length - 1)].id);
  // Every section form takes the same { data, onChange } contract for one resume field.
  // onChange accepts a new value or an updater `(current) => next`; the updater
  // form lets async work (e.g. AI Enhance) patch the latest value instead of
  // overwriting edits made while the request was running.
  const sectionProps = (key) => ({
    data: resumeData[key],
    onChange: (value) =>
      setResumeData((prev) => ({ ...prev, [key]: typeof value === "function" ? value(prev[key]) : value })),
  });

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
          className="min-w-0 flex-1 rounded bg-transparent px-2 py-1 text-[0.95rem] font-medium text-bone-50 outline-none hover:bg-ink-800 focus:bg-ink-800"
          aria-label="Resume title"
        />
        <span className={`text-xs ${isDirty ? "text-accent-400" : "text-bone-700"}`}>
          {saving ? "Saving…" : isDirty ? "● Unsaved changes" : "All changes saved"}
        </span>

        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => setDesignOpen(true)} className="btn btn-ghost btn-sm">
            <Palette className="size-4" /> Design
          </button>
          <button onClick={openEnhancer} className="btn btn-sm text-accent-300 ring-1 ring-accent-500/40 bg-accent-500/10 hover:bg-accent-500/20">
            <Sparkles className="size-4" /> Enhance with AI
          </button>
          <button onClick={toggleVisibility} className="btn btn-ghost btn-sm" title="Toggle public link">
            {resumeData.public ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
            {resumeData.public ? "Public" : "Private"}
          </button>
          {resumeData.public && (
            <button onClick={shareResume} className="btn btn-ghost btn-sm">
              <Share2 className="size-4" /> Share
            </button>
          )}
          <button onClick={downloadPdf} disabled={downloading} className="btn btn-ghost btn-sm" title="Download a PDF with clickable links">
            {downloading ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />} Download PDF
          </button>
          <button
            onClick={() => window.print()}
            className="btn btn-ghost btn-sm"
            title="Print, or choose “Save as PDF” for a text-based PDF that applicant-tracking systems can read"
            aria-label="Print"
          >
            <Printer className="size-4" />
          </button>
          <button onClick={saveResume} disabled={saving || !isDirty} className="btn btn-primary btn-sm" title="Save (Ctrl+S)">
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} Save
          </button>
        </div>
      </div>

      {/* min-w-0 on both columns: grid items default to min-width: auto, so the
          section tab bar's full width would otherwise widen the column (and the
          page) on phones instead of scrolling inside its panel. */}
      <div className="grid gap-8 lg:grid-cols-12">
        {/* Editor */}
        <div className="min-w-0 lg:col-span-5 print:hidden">
          <div className="panel overflow-hidden">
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

            {/* Section stepper */}
            <div className="relative border-b border-ink-700">
              <div className="flex overflow-x-auto">
                {SECTIONS.map((section, i) => {
                  const Icon = section.icon;
                  const isActive = i === activeSectionIndex;
                  return (
                    <button
                      key={section.id}
                      onClick={() => goToStep(i)}
                      className={`group flex min-w-[4.25rem] flex-1 flex-col items-center gap-1 px-1 py-3 transition-colors ${
                        isActive ? "bg-ink-800 text-bone-50" : "text-bone-500 hover:text-bone-100"
                      }`}
                      title={section.name}
                    >
                      <Icon className="size-4" />
                      <span className="text-[0.65rem]">{section.name}</span>
                    </button>
                  );
                })}
              </div>
              <div
                className="absolute bottom-0 left-0 h-0.5 bg-accent-500 transition-all duration-500"
                style={{ width: `${((activeSectionIndex + 1) * 100) / SECTIONS.length}%` }}
              />
            </div>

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
                onClick={() => goToStep(activeSectionIndex - 1)}
                disabled={activeSectionIndex === 0}
                className="btn btn-quiet btn-sm"
              >
                <ChevronLeft className="size-4" /> Previous
              </button>
              <span className="text-xs text-bone-700">
                {activeSectionIndex + 1} / {SECTIONS.length}
              </span>
              {activeSectionIndex < SECTIONS.length - 1 ? (
                <button onClick={() => goToStep(activeSectionIndex + 1)} className="btn btn-ghost btn-sm">
                  Next <ChevronRight className="size-4" />
                </button>
              ) : (
                <button onClick={openEnhancer} className="btn btn-primary btn-sm">
                  <Sparkles className="size-4" /> Enhance
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Preview */}
        <div className="min-w-0 lg:col-span-7">
          <div className="lectern p-4 sm:p-6 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto print:static print:max-h-none print:overflow-visible print:border-0 print:p-0">
            <div className="mb-4 flex items-center justify-between print:hidden">
              <p className="text-sm font-medium text-bone-100">Live preview</p>
              <button onClick={() => setDesignOpen(true)} className="text-xs text-bone-500 hover:text-bone-100">
                Change design →
              </button>
            </div>
            <ResumePreview
              data={resumeData}
              template={resumeData.template}
              accentColor={resumeData.accent_color}
              fontFamily={resumeData.font_family}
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
