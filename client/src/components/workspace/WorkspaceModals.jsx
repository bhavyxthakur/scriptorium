/**
 * Dialogs opened from the Workspace page: create, upload (PDF import), rename,
 * move, folder create/edit, and a generic delete confirmation.
 *
 * Each dialog owns only its own form state and hands the result to the page
 * via onSubmit / onConfirm; the page performs the API call and closes it.
 * Text inputs are trimmed before submitting, and a blank (or whitespace-only)
 * value keeps the submit button disabled. Dialogs that submit show a busy
 * state until the page's onSubmit settles, so a double click or a second
 * Enter can't send the request twice.
 */
import { Briefcase, Check, FolderClosed, GraduationCap, Inbox, Loader2, UploadCloud } from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import Modal from "../ui/Modal";
import { FOLDER_COLORS } from "./helpers";

// The picker's `accept` filter can be bypassed ("All files", or a drop), so check again.
const isPdf = (file) => file.type === "application/pdf" || /\.pdf$/i.test(file.name);

// Folder picker; the empty value means Unfiled.
const FolderSelect = ({ folders, value, onChange }) => (
  <label className="block">
    <span className="label">Folder</span>
    <select className="field" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Unfiled</option>
      {folders.map((f) => (
        <option key={f._id} value={f._id}>
          {f.name}
        </option>
      ))}
    </select>
  </label>
);

// The two kinds of resume offered when creating one (field `resume_type`).
const RESUME_TYPES = [
  {
    id: "standard",
    icon: Briefcase,
    title: "Experienced professional",
    text: "Summary and work experience first.",
  },
  {
    id: "fresher",
    icon: GraduationCap,
    title: "Fresher / student",
    text: "Career objective, education and projects first, on the Graduate template.",
  },
];

// On success onSubmit navigates to the builder, which unmounts this dialog.
export const CreateResumeModal = ({ folders, defaultFolder, onClose, onSubmit }) => {
  const [title, setTitle] = useState("");
  const [resumeType, setResumeType] = useState("standard");
  const [folderId, setFolderId] = useState(defaultFolder || "");
  const [busy, setBusy] = useState(false);

  return (
    <Modal title="Create a new resume" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy || !title.trim()) return;
          setBusy(true);
          await onSubmit({ title: title.trim(), folderId, resumeType });
          setBusy(false);
        }}
      >
        <fieldset>
          <legend className="label">Type of resume</legend>
          <div role="radiogroup" aria-label="Type of resume" className="grid gap-2 sm:grid-cols-2">
            {RESUME_TYPES.map(({ id, icon: Icon, title: typeTitle, text }) => {
              const selected = resumeType === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setResumeType(id)}
                  className={`rounded-lg border p-3 text-left transition-colors ${
                    selected ? "border-accent-500 bg-accent-500/10" : "border-ink-600 hover:border-ink-500"
                  }`}
                >
                  <span className="flex items-center gap-2 text-sm font-medium text-bone-50">
                    <Icon className={`size-4 ${selected ? "text-accent-400" : "text-bone-500"}`} /> {typeTitle}
                  </span>
                  <span className="mt-1 block text-xs leading-relaxed text-bone-500">{text}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
        <label className="block">
          <span className="label">Title</span>
          <input
            autoFocus
            className="field"
            placeholder={resumeType === "fresher" ? "e.g. Software Developer — Campus Placements" : "e.g. Frontend Engineer — Acme"}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            required
          />
        </label>
        <FolderSelect folders={folders} value={folderId} onChange={setFolderId} />
        <button disabled={busy || !title.trim()} className="btn btn-primary w-full">
          {busy && <Loader2 className="size-4 animate-spin" />} Create and open
        </button>
      </form>
    </Modal>
  );
};

export const UploadResumeModal = ({ folders, defaultFolder, onClose, onSubmit }) => {
  const [title, setTitle] = useState("");
  const [file, setFile] = useState(null);
  const [folderId, setFolderId] = useState(defaultFolder || "");
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);

  // Accept a file from the picker or a drop; pre-fill the title from its name if still empty.
  // Anything that isn't a PDF is rejected (the current choice, if any, is kept).
  const pick = (f) => {
    if (!f || busy) return;
    if (!isPdf(f)) {
      toast.error("Please choose a PDF file");
      return;
    }
    setFile(f);
    if (!title.trim()) setTitle(f.name.replace(/\.pdf$/i, ""));
  };

  // The import takes a while; the dialog can't be dismissed mid-upload.
  return (
    <Modal title="Upload an existing resume" onClose={busy ? () => {} : onClose}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy || !file || !title.trim()) return;
          setBusy(true);
          await onSubmit({ title: title.trim(), file, folderId });
          setBusy(false);
        }}
      >
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            pick(e.dataTransfer.files[0]);
          }}
          className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed px-4 py-9 text-center transition-colors ${
            dragging || file ? "border-silver-500 bg-silver-500/5" : "border-ink-500 hover:border-silver-600"
          }`}
        >
          <UploadCloud className={`size-10 stroke-1 ${file ? "text-silver-400" : "text-bone-500"}`} />
          {file ? (
            <p className="text-sm text-silver-200">{file.name}</p>
          ) : (
            <>
              <p className="text-sm text-bone-300">Drop a PDF here or click to browse</p>
              <p className="text-xs text-bone-500">The AI reads it and fills in every section for you — about 20 seconds</p>
            </>
          )}
          <input
            type="file"
            accept=".pdf,application/pdf"
            hidden
            onChange={(e) => {
              pick(e.target.files?.[0]);
              e.target.value = ""; // so re-choosing the same file still fires change
            }}
          />
        </label>

        <label className="block">
          <span className="label">Title</span>
          <input className="field" placeholder="Resume title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required />
        </label>
        <FolderSelect folders={folders} value={folderId} onChange={setFolderId} />

        <button disabled={busy || !file || !title.trim()} className="btn btn-primary w-full">
          {busy && <Loader2 className="size-4 animate-spin" />}
          {busy ? "Reading your resume…" : "Import resume"}
        </button>
      </form>
    </Modal>
  );
};

// onSubmit(title) is awaited; the page closes the dialog on success.
export const RenameModal = ({ resume, onClose, onSubmit }) => {
  const [title, setTitle] = useState(resume.title || "");
  const [busy, setBusy] = useState(false);
  return (
    <Modal title="Rename resume" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy || !title.trim()) return;
          setBusy(true);
          await onSubmit(title.trim());
          setBusy(false);
        }}
      >
        <input
          autoFocus
          className="field"
          aria-label="Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onFocus={(e) => e.target.select()}
          maxLength={120}
          required
        />
        <button disabled={busy || !title.trim()} className="btn btn-primary w-full">
          {busy && <Loader2 className="size-4 animate-spin" />} Save title
        </button>
      </form>
    </Modal>
  );
};

// onSubmit({ name, color }) is awaited; the page closes the dialog on success.
export const FolderModal = ({ folder, onClose, onSubmit }) => {
  const [name, setName] = useState(folder?.name || "");
  const [color, setColor] = useState(folder?.color || FOLDER_COLORS[0]);
  const [busy, setBusy] = useState(false);

  return (
    <Modal title={folder ? "Edit folder" : "New folder"} onClose={onClose}>
      <form
        className="space-y-5"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy || !name.trim()) return;
          setBusy(true);
          await onSubmit({ name: name.trim(), color });
          setBusy(false);
        }}
      >
        <label className="block">
          <span className="label">Name</span>
          <input
            autoFocus
            maxLength={60}
            className="field"
            placeholder="e.g. Summer internships"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </label>
        <div>
          <span className="label">Colour</span>
          <div className="flex gap-2">
            {FOLDER_COLORS.map((c) => (
              <button
                type="button"
                key={c}
                onClick={() => setColor(c)}
                className={`grid size-8 place-items-center rounded-full ring-offset-2 ring-offset-ink-850 ${
                  color === c ? "ring-2 ring-silver-400" : ""
                }`}
                style={{ background: c }}
                aria-label={`Colour ${c}`}
                aria-pressed={color === c}
              >
                {color === c && <Check className="size-4 text-ink-950" />}
              </button>
            ))}
          </div>
        </div>
        <button disabled={busy || !name.trim()} className="btn btn-primary w-full">
          {busy && <Loader2 className="size-4 animate-spin" />} {folder ? "Save folder" : "Create folder"}
        </button>
      </form>
    </Modal>
  );
};

// One-click list of destinations ("Unfiled" first); the current location is ticked.
export const MoveModal = ({ resume, folders, onClose, onSubmit }) => {
  // A resume whose folder was deleted is shown (and ticked) as Unfiled.
  const current = folders.some((f) => f._id === resume.folderId) ? resume.folderId : "";
  return (
    <Modal title={`Move “${resume.title}”`} onClose={onClose}>
      <div className="max-h-80 space-y-1 overflow-auto">
        {[{ _id: "", name: "Unfiled" }, ...folders].map((f) => (
          <button
            key={f._id || "unfiled"}
            onClick={() => onSubmit(f._id || null)}
            className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm transition-colors ${
              current === f._id ? "bg-silver-500/10 text-silver-200" : "text-bone-300 hover:bg-ink-800"
            }`}
          >
            {f._id ? (
              <FolderClosed className="size-4" style={{ color: f.color }} />
            ) : (
              <Inbox className="size-4" />
            )}
            {f.name}
            {current === f._id && <Check className="ml-auto size-4" />}
          </button>
        ))}
      </div>
    </Modal>
  );
};

// Generic "are you sure?" dialog, used for deleting resumes and folders.
// onConfirm is awaited with both buttons disabled, so a double click can't
// send the request twice.
export const ConfirmModal = ({ title, message, confirmLabel = "Delete", onClose, onConfirm }) => {
  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={title} onClose={busy ? () => {} : onClose}>
      <p className="text-sm leading-relaxed text-bone-300">{message}</p>
      <div className="mt-6 flex justify-end gap-3">
        <button onClick={onClose} disabled={busy} className="btn btn-ghost" autoFocus>
          Cancel
        </button>
        <button onClick={confirm} disabled={busy} className="btn btn-danger">
          {busy && <Loader2 className="size-4 animate-spin" />}
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
};
