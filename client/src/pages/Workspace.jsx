/**
 * Workspace dashboard (route /app, the index of AppLayout).
 *
 * Lists the user's resumes and folders, with a folder sidebar (FolderSidebar),
 * search, sort, grid/list views (ResumeCard / ResumeRow) and all resume and
 * folder actions via the dialogs in WorkspaceModals. Resumes can be filed by
 * dragging them onto a folder.
 *
 * All data is loaded once on mount and then kept in sync locally from each API
 * response, so the list updates without refetching. The selected folder, search
 * and sort are kept in the URL. Shortcuts: "/" focuses search, "N" starts a new resume.
 */
import { BookOpen, CloudOff, FilePlus2, LayoutGrid, List, Loader2, RotateCw, Search, Sparkles, UploadCloud } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import toast from "react-hot-toast";
import api, { errorMessage } from "../configs/api";
import FolderSidebar from "../components/workspace/FolderSidebar";
import { ResumeCard, ResumeRow } from "../components/workspace/ResumeItems";
import {
  ConfirmModal,
  CreateResumeModal,
  FolderModal,
  MoveModal,
  RenameModal,
  UploadResumeModal,
} from "../components/workspace/WorkspaceModals";
import useTitle from "../lib/useTitle";
import { SAMPLE_RESUME } from "../configs/sampleResume";

// Read a UI preference from localStorage; storage can throw (e.g. blocked
// cookies / private mode), in which case the default is used.
const readPref = (key, fallback) => {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
};

// Case-insensitive A–Z comparison that tolerates a missing value, shared by
// the resume title sort and the folder list ("alpha" < "Bravo" < "charlie").
const byName = (a, b) => (a || "").localeCompare(b || "", undefined, { sensitivity: "base" });

// The sidebar always lists folders alphabetically, whatever order the API
// returned them in and after every create / rename.
const sortFolders = (list) => [...list].sort((a, b) => byName(a.name, b.name));

// Placeholder layout while the workspace loads: header, sidebar and a grid of
// card shapes, so the page doesn't jump when the real content arrives.
const WorkspaceSkeleton = () => (
  <div className="mx-auto max-w-[1500px] animate-pulse px-5 py-8 md:px-8" aria-busy="true" aria-label="Loading your workspace">
    <div className="pb-8">
      <div className="h-7 w-56 rounded bg-ink-800" />
      <div className="mt-2 h-4 w-40 rounded bg-ink-800/70" />
    </div>
    <div className="grid gap-8 lg:grid-cols-[260px_1fr]">
      <div className="panel h-64" />
      <div className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-[repeat(auto-fill,minmax(190px,1fr))]">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i}>
            <div className="aspect-[8.5/11] rounded-md bg-ink-800" />
            <div className="mt-3 h-4 w-3/4 rounded bg-ink-800" />
            <div className="mt-1.5 h-3 w-1/2 rounded bg-ink-800/70" />
          </div>
        ))}
      </div>
    </div>
  </div>
);

const Workspace = () => {
  const { user } = useSelector((state) => state.auth);
  const navigate = useNavigate();

  useTitle("Workspace");

  const [resumes, setResumes] = useState([]);
  const [folders, setFolders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  // Selected folder, search and sort live in the URL (?folder=&q=&sort=), so
  // they survive a trip to the builder and back, and Back/Forward work.
  const [params, setParams] = useSearchParams();
  const requestedFolder = params.get("folder") || "all";
  // The search box is local state so typing is instant; it is mirrored to ?q=
  // (below) without waiting on the router for every keystroke.
  const [query, setQuery] = useState(() => params.get("q") || "");
  const sort = params.get("sort") || "updated";
  const setParam = useCallback(
    (key, value, fallback) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (!value || value === fallback) next.delete(key);
          else next.set(key, value);
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );
  const setActive = useCallback((v) => setParam("folder", v, "all"), [setParam]);
  const setSort = (v) => setParam("sort", v, "updated");
  const searchRef = useRef(null);
  useEffect(() => {
    // Only touch the URL when the search really changed: a no-op replace would
    // still navigate, and could cancel a navigation started meanwhile (e.g.
    // opening a resume right after the page loads).
    const current = new URLSearchParams(window.location.search).get("q") || "";
    if (current === query.trim()) return;
    const t = setTimeout(() => setParam("q", query.trim(), ""), 300);
    return () => clearTimeout(t);
  }, [query, setParam]);
  const [creatingExample, setCreatingExample] = useState(false);
  const [view, setView] = useState(() => readPref("archive-view", "grid")); // "grid" | "list", remembered per browser
  const [modal, setModal] = useState(null); // { type, resume?, folder? }

  // Stable identity: Modal re-binds its Escape-key listener whenever onClose changes.
  const closeModal = useCallback(() => setModal(null), []);

  // Resumes and folders are independent requests, so fetch them in parallel.
  // A failure shows an error panel with Retry — never the "no resumes yet"
  // state, which would suggest the user's work had gone.
  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [resumeRes, folderRes] = await Promise.all([api.get("/api/users/resumes"), api.get("/api/folders")]);
      setResumes(resumeRes.data.resumes);
      setFolders(sortFolders(folderRes.data.folders));
    } catch (error) {
      setLoadError(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Keyboard shortcuts: "/" focuses search, "N" opens New resume. Ignored while
  // typing in a field or when a dialog is open; Escape in search clears it.
  useEffect(() => {
    const onKey = (e) => {
      if (modal || e.ctrlKey || e.metaKey || e.altKey) return;
      const typing = e.target.closest?.("input, textarea, select, [contenteditable=true]");
      if (typing) {
        if (e.key === "Escape" && e.target === searchRef.current) {
          setQuery("");
          searchRef.current.blur();
        }
        return;
      }
      if (e.key === "/") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        setModal({ type: "create" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    try {
      localStorage.setItem("archive-view", view);
    } catch {
      /* preference only */
    }
  }, [view]);

  const folderById = useMemo(() => Object.fromEntries(folders.map((f) => [f._id, f])), [folders]);
  // "all" | "unfiled" | folderId; a stale ?folder= (deleted folder) falls back to All.
  const active =
    requestedFolder === "unfiled" || folderById[requestedFolder] ? requestedFolder : "all";

  // Sidebar badge counts, keyed "all" | "unfiled" | folderId. A resume whose
  // folderId points at a folder that no longer exists counts as Unfiled, so it
  // never disappears from every view.
  const counts = useMemo(() => {
    const c = { all: resumes.length, unfiled: 0 };
    for (const r of resumes) {
      if (r.folderId && folderById[r.folderId]) c[r.folderId] = (c[r.folderId] || 0) + 1;
      else c.unfiled += 1;
    }
    return c;
  }, [resumes, folderById]);

  // What the main panel shows: (1) scope to the selected sidebar entry, using
  // the same "orphaned counts as Unfiled" rule as `counts`; (2) match the
  // search against title or profession, case-insensitively; (3) sort —
  // "updated" and "created" are newest first, "title" is A–Z ignoring case
  // (and safe for a resume with no title).
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return resumes
      .filter((r) => {
        if (active === "unfiled") return !r.folderId || !folderById[r.folderId];
        if (active !== "all") return r.folderId === active;
        return true;
      })
      .filter(
        (r) =>
          !q ||
          r.title?.toLowerCase().includes(q) ||
          r.personal_info?.profession?.toLowerCase().includes(q),
      )
      .sort((a, b) => {
        if (sort === "title") return byName(a.title, b.title);
        if (sort === "created") return new Date(b.createdAt) - new Date(a.createdAt);
        return new Date(b.updatedAt) - new Date(a.updatedAt);
      });
  }, [resumes, active, query, sort, folderById]);

  const activeLabel =
    active === "all" ? "All resumes" : active === "unfiled" ? "Unfiled" : folderById[active]?.name;
  // New/uploaded resumes are pre-filed into the folder being viewed, if any.
  const defaultFolder = active !== "all" && active !== "unfiled" ? active : "";

  // ── resume actions ──
  const replaceResume = (updated) =>
    setResumes((list) => list.map((r) => (r._id === updated._id ? updated : r)));

  // Partial update (e.g. { title } or { folderId }). Throws on failure so each
  // caller can decide how to report it.
  const updateResume = async (resumeId, resumeData) => {
    const { data } = await api.put("/api/resumes/update", { resumeId, resumeData });
    replaceResume(data.resume);
    return data.resume;
  };

  // Second step of create/import; failures only warn, since the resume itself was created.
  const fileIntoFolder = async (resumeId, folderId) => {
    try {
      await api.put("/api/resumes/update", { resumeId, resumeData: { folderId } });
    } catch (error) {
      toast.error(`Resume created, but it couldn't be added to the folder: ${errorMessage(error)}`);
    }
  };

  // The create endpoint takes the title and resume type; filing into a folder
  // is a second request. Either way the user goes straight to the builder.
  const createResume = async ({ title, folderId, resumeType }) => {
    try {
      const { data } = await api.post("/api/resumes/create", { title, resume_type: resumeType });
      // The resume exists now: a failed filing step must not stop us opening it
      // (a retry would create a second copy).
      if (folderId) await fileIntoFolder(data.resume._id, folderId);
      navigate(`/app/builder/${data.resume._id}`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  // First-run shortcut: a new resume pre-filled with the fictional example, so a
  // new user can see a finished resume and edit it rather than start blank.
  const createExample = async () => {
    if (creatingExample) return;
    setCreatingExample(true);
    try {
      const { data } = await api.post("/api/resumes/create", { title: "Example resume", resume_type: "standard" });
      // eslint-disable-next-line no-unused-vars
      const { title, ...content } = SAMPLE_RESUME;
      await api.put("/api/resumes/update", { resumeId: data.resume._id, resumeData: content });
      navigate(`/app/builder/${data.resume._id}`);
    } catch (error) {
      toast.error(errorMessage(error));
      setCreatingExample(false);
    }
  };

  // PDF import: text is extracted in the browser, then the API has the AI
  // parse it into a new resume, which is opened in the builder for review.
  const uploadResume = async ({ title, file, folderId }) => {
    try {
      // The PDF reader (pdf.js) is large, so it is downloaded only when first needed.
      const { default: pdfToText } = await import("react-pdftotext");
      const resumeText = await pdfToText(file);
      if (!resumeText?.trim()) {
        toast.error("No text found in this PDF. It may be a scanned image — try a PDF exported from Word or Google Docs.");
        return;
      }
      const { data } = await api.post("/api/ai/upload-resume", { title, resumeText });
      toast.success("Resume imported");
      if (folderId) await fileIntoFolder(data.resumeId, folderId);
      navigate(`/app/builder/${data.resumeId}`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  // Shared by drag-and-drop (FolderSidebar) and the "Move to folder" dialog.
  // folderId is a folder id, or null for Unfiled. Dropping a resume where it
  // already is does nothing; Unfiled is sent as "" (the API accepts "" or null).
  const moveResume = async (resumeId, folderId) => {
    const resume = resumes.find((r) => r._id === resumeId);
    if (!resume || (resume.folderId || null) === folderId) return;
    try {
      await updateResume(resumeId, { folderId: folderId || "" });
      toast.success(folderId ? `Filed in ${folderById[folderId]?.name}` : "Moved to Unfiled");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  // Per-resume actions handed to ResumeCard / ResumeRow (and their menus).
  // Destructive or input-needing actions open a dialog instead of acting directly.
  const actions = {
    open: (r) => navigate(`/app/builder/${r._id}`),
    enhance: (r) => navigate(`/app/enhance/${r._id}`),
    viewPublic: (r) => window.open(`/view/${r._id}`, "_blank", "noopener"),
    copyLink: async (r) => {
      try {
        await navigator.clipboard.writeText(`${window.location.origin}/view/${r._id}`);
        toast.success("Share link copied");
      } catch {
        toast.error("Couldn't copy the link — open the public page and copy it from the address bar");
      }
    },
    toggleVisibility: async (r) => {
      try {
        await updateResume(r._id, { public: !r.public });
        toast.success(r.public ? "Resume is now private" : "Resume is public — anyone with the link can view it");
      } catch (error) {
        toast.error(errorMessage(error));
      }
    },
    rename: (r) => setModal({ type: "rename", resume: r }),
    move: (r) => setModal({ type: "move", resume: r }),
    remove: (r) => setModal({ type: "delete", resume: r }),
    duplicate: async (r) => {
      try {
        const { data } = await api.post(`/api/resumes/duplicate/${r._id}`, {});
        setResumes((list) => [data.resume, ...list]);
        toast.success("Resume duplicated");
      } catch (error) {
        toast.error(errorMessage(error));
      }
    },
  };

  // ── folder actions ──
  // Create or edit, depending on whether the open dialog was given a folder.
  // New and renamed folders are re-sorted into place; new ones are selected straight away.
  const saveFolder = async ({ name, color }) => {
    try {
      if (modal.folder) {
        const { data } = await api.put(`/api/folders/${modal.folder._id}`, { name, color });
        setFolders((list) => sortFolders(list.map((f) => (f._id === data.folder._id ? data.folder : f))));
      } else {
        const { data } = await api.post("/api/folders", { name, color });
        setFolders((list) => sortFolders([...list, data.folder]));
        setActive(data.folder._id);
      }
      closeModal();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  // Deleting a folder keeps its resumes: mirror that locally by un-filing
  // them, and fall back to "All resumes" if the deleted folder was open.
  const deleteFolder = async (folder) => {
    try {
      await api.delete(`/api/folders/${folder._id}`);
      setFolders((list) => list.filter((f) => f._id !== folder._id));
      setResumes((list) => list.map((r) => (r.folderId === folder._id ? { ...r, folderId: null } : r)));
      if (active === folder._id) setActive("all");
      toast.success("Folder deleted");
      closeModal();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  if (loading) return <WorkspaceSkeleton />;

  if (loadError) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center px-5 py-24 text-center">
        <div className="grid size-12 place-items-center rounded-lg bg-accent-500/10 ring-1 ring-accent-500/30">
          <CloudOff className="size-5 text-accent-400" />
        </div>
        <h1 className="heading mt-6 text-2xl">Couldn't load your workspace</h1>
        <p className="mt-2 text-sm text-bone-500">{loadError} Your resumes are safe.</p>
        <button onClick={load} className="btn btn-primary mt-7">
          <RotateCw className="size-4" /> Try again
        </button>
      </div>
    );
  }

  // No stray ", " when the account has no (or a blank) name.
  const firstName = user?.name?.trim().split(/\s+/)[0];

  return (
    <div className="mx-auto max-w-[1500px] px-5 py-8 md:px-8">
      <header className="flex flex-col justify-between gap-6 pb-8 md:flex-row md:items-end">
        <div>
          <h1 className="heading text-2xl">{firstName ? `Welcome back, ${firstName}` : "Welcome back"}</h1>
          <p className="mt-1 text-sm text-bone-500">
            {resumes.length} {resumes.length === 1 ? "resume" : "resumes"} across {folders.length}{" "}
            {folders.length === 1 ? "folder" : "folders"}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button onClick={() => setModal({ type: "upload" })} className="btn btn-ghost">
            <UploadCloud className="size-4" /> Upload PDF
          </button>
          <button onClick={() => setModal({ type: "create" })} className="btn btn-primary">
            <FilePlus2 className="size-4" /> New resume
          </button>
        </div>
      </header>

      <div className="grid gap-8 lg:grid-cols-[260px_1fr]">
        <FolderSidebar
          folders={folders}
          counts={counts}
          active={active}
          onSelect={setActive}
          onDropResume={moveResume}
          onNewFolder={() => setModal({ type: "folder" })}
          onEditFolder={(folder) => setModal({ type: "folder", folder })}
          onDeleteFolder={(folder) => setModal({ type: "delete-folder", folder })}
        />

        <section className="min-w-0">
          <div className="mb-6 flex flex-wrap items-center gap-3">
            <h2 className="mr-auto text-base font-semibold text-bone-50">
              {activeLabel}
              <span className="ml-2 font-sans text-sm text-bone-500">{visible.length}</span>
            </h2>
            <label className="relative w-full sm:w-auto">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-bone-500" />
              <input
                ref={searchRef}
                type="search"
                className="field w-full py-2 pl-9 pr-9 sm:w-56"
                placeholder="Search resumes…"
                aria-label="Search resumes"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-ink-600 px-1.5 text-[0.65rem] text-bone-500 sm:block pointer-coarse:hidden">
                /
              </kbd>
            </label>
            <select className="field w-auto py-2" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
              <option value="updated">Last edited</option>
              <option value="created">Newest</option>
              <option value="title">Title A–Z</option>
            </select>
            <div className="flex rounded-md ring-1 ring-ink-600">
              {[
                ["grid", LayoutGrid],
                ["list", List],
              ].map(([key, Icon]) => (
                <button
                  key={key}
                  onClick={() => setView(key)}
                  className={`p-2 transition-colors ${view === key ? "bg-silver-500/15 text-silver-300" : "text-bone-500 hover:text-bone-100"}`}
                  aria-label={`${key} view`}
                  aria-pressed={view === key}
                >
                  <Icon className="size-4" />
                </button>
              ))}
            </div>
          </div>

          {visible.length === 0 ? (
            <div className="panel flex flex-col items-center px-6 py-20 text-center">
              <div className="grid size-12 place-items-center rounded-lg bg-accent-500/10 ring-1 ring-accent-500/30">
                <Sparkles className="size-5 text-accent-400" />
              </div>
              <h3 className="heading mt-6 text-xl">
                {query ? "Nothing matches your search" : "No resumes here yet"}
              </h3>
              <p className="mt-2 max-w-sm text-sm text-bone-500">
                {query
                  ? "Try a different title or clear the search."
                  : "Create a resume from scratch, or upload an existing PDF and the AI will do the typing."}
              </p>
              {!query && (
                <div className="mt-7 flex flex-wrap justify-center gap-3">
                  <button onClick={() => setModal({ type: "upload" })} className="btn btn-ghost">
                    <UploadCloud className="size-4" /> Upload PDF
                  </button>
                  <button onClick={() => setModal({ type: "create" })} className="btn btn-primary">
                    <FilePlus2 className="size-4" /> New resume
                  </button>
                </div>
              )}
              {!query && resumes.length === 0 && (
                <button
                  onClick={createExample}
                  disabled={creatingExample}
                  className="mt-5 inline-flex items-center gap-1.5 text-sm text-bone-500 underline-offset-4 hover:text-bone-100 hover:underline"
                >
                  {creatingExample ? <Loader2 className="size-4 animate-spin" /> : <BookOpen className="size-4" />}
                  Or start from a finished example
                </button>
              )}
            </div>
          ) : view === "grid" ? (
            <div className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-[repeat(auto-fill,minmax(190px,1fr))]">
              {/* Cards show a folder tag only in "All resumes"; inside a folder it would be redundant. */}
              {visible.map((resume) => (
                <ResumeCard
                  key={resume._id}
                  resume={resume}
                  folder={active === "all" ? folderById[resume.folderId] : null}
                  actions={actions}
                />
              ))}
            </div>
          ) : (
            <div className="panel">
              <table className="w-full table-fixed">
                <thead>
                  <tr className="border-b border-ink-700 text-left">
                    <th className="label py-3 pl-4 font-medium">Name</th>
                    <th className="label hidden w-44 px-3 font-medium md:table-cell">Folder</th>
                    <th className="label hidden w-36 px-3 font-medium lg:table-cell">Template</th>
                    <th className="label hidden w-32 px-3 font-medium sm:table-cell">Edited</th>
                    <th className="label w-28 px-3 font-medium">Visibility</th>
                    <th className="w-14" />
                  </tr>
                </thead>
                <tbody>
                  {visible.map((resume) => (
                    <ResumeRow key={resume._id} resume={resume} folder={folderById[resume.folderId]} actions={actions} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {modal?.type === "create" && (
        <CreateResumeModal folders={folders} defaultFolder={defaultFolder} onClose={closeModal} onSubmit={createResume} />
      )}
      {modal?.type === "upload" && (
        <UploadResumeModal folders={folders} defaultFolder={defaultFolder} onClose={closeModal} onSubmit={uploadResume} />
      )}
      {modal?.type === "rename" && (
        <RenameModal
          resume={modal.resume}
          onClose={closeModal}
          onSubmit={async (title) => {
            try {
              await updateResume(modal.resume._id, { title });
              toast.success("Renamed");
              closeModal();
            } catch (error) {
              toast.error(errorMessage(error));
            }
          }}
        />
      )}
      {modal?.type === "move" && (
        <MoveModal
          resume={modal.resume}
          folders={folders}
          onClose={closeModal}
          onSubmit={async (folderId) => {
            closeModal();
            await moveResume(modal.resume._id, folderId);
          }}
        />
      )}
      {modal?.type === "folder" && <FolderModal folder={modal.folder} onClose={closeModal} onSubmit={saveFolder} />}
      {modal?.type === "delete-folder" && (
        <ConfirmModal
          title={`Delete “${modal.folder.name}”?`}
          message="The folder will be removed. Resumes inside it are kept and moved to Unfiled."
          confirmLabel="Delete folder"
          onClose={closeModal}
          onConfirm={() => deleteFolder(modal.folder)}
        />
      )}
      {modal?.type === "delete" && (
        <ConfirmModal
          title={`Delete “${modal.resume.title}”?`}
          message="This permanently deletes the resume and its public link. This cannot be undone."
          onClose={closeModal}
          onConfirm={async () => {
            try {
              await api.delete(`/api/resumes/delete/${modal.resume._id}`);
              setResumes((list) => list.filter((r) => r._id !== modal.resume._id));
              toast.success("Resume deleted");
              closeModal();
            } catch (error) {
              toast.error(errorMessage(error));
            }
          }}
        />
      )}
    </div>
  );
};

export default Workspace;
