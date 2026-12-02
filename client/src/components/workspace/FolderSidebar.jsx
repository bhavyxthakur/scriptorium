/**
 * Workspace sidebar: "All resumes", "Unfiled" and the user's folders, each
 * with a resume count, plus create / rename / delete folder controls.
 *
 * Also the drop zone for filing: dragging a ResumeCard or ResumeRow onto
 * "Unfiled" or a folder calls onDropResume(resumeId, folderId | null).
 * Folder list, counts and selection all live in the Workspace page; this
 * component renders them and reports events.
 */
import { Archive, FolderClosed, FolderOpen, FolderPlus, Inbox, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { DRAG_TYPE } from "./helpers";

const FolderSidebar = ({ folders, counts, active, onSelect, onDropResume, onNewFolder, onEditFolder, onDeleteFolder }) => {
  const [dragTarget, setDragTarget] = useState(null); // entry currently highlighted as a drop target

  // folderKey: "unfiled" | folder id — "all" is not a drop target
  const dropProps = (folderKey) => ({
    // Only accept our own resume drags; calling preventDefault is what marks
    // the element as a valid drop target for the browser.
    onDragOver: (e) => {
      if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
      e.preventDefault();
      setDragTarget(folderKey);
    },
    // Only clear the highlight if it still belongs to this entry (the pointer
    // may already be over a neighbouring one).
    onDragLeave: () => setDragTarget((t) => (t === folderKey ? null : t)),
    onDrop: (e) => {
      e.preventDefault();
      setDragTarget(null);
      const resumeId = e.dataTransfer.getData(DRAG_TYPE);
      if (resumeId) onDropResume(resumeId, folderKey === "unfiled" ? null : folderKey);
    },
  });

  // One sidebar entry. `extra.folder` adds the rename/delete buttons, which
  // replace the count on hover *and* while anything in the row has keyboard
  // focus (group-focus-within), so they're reachable without a mouse. Below
  // the lg breakpoint and on coarse (touch) pointers there is no hover, so
  // they are always shown there, next to the count. `extra.color` tints the
  // folder icon.
  const item = (key, label, Icon, count, extra = {}) => (
    <div
      key={key}
      {...(key !== "all" ? dropProps(key) : {})}
      className={`group flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors ${
        dragTarget === key
          ? "bg-silver-500/20 ring-1 ring-silver-500"
          : active === key
            ? "bg-silver-500/10 text-silver-200"
            : "text-bone-300 hover:bg-ink-800"
      }`}
    >
      <button onClick={() => onSelect(key)} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
        <Icon className="size-4 shrink-0" style={extra.color ? { color: extra.color } : undefined} />
        <span className="truncate">{label}</span>
      </button>
      {extra.folder && (
        <span className="hidden items-center gap-0.5 group-focus-within:flex group-hover:flex max-lg:flex pointer-coarse:flex">
          <button onClick={() => onEditFolder(extra.folder)} className="rounded p-1 text-bone-500 hover:text-silver-300" aria-label="Rename folder">
            <Pencil className="size-3.5" />
          </button>
          <button onClick={() => onDeleteFolder(extra.folder)} className="rounded p-1 text-bone-500 hover:text-accent-300" aria-label="Delete folder">
            <Trash2 className="size-3.5" />
          </button>
        </span>
      )}
      <span
        className={`text-xs tabular-nums text-bone-500 ${
          extra.folder ? "lg:group-focus-within:hidden lg:group-hover:hidden" : ""
        }`}
      >
        {count}
      </span>
    </div>
  );

  return (
    <aside className="panel h-fit p-4 lg:sticky lg:top-20">
      <p className="px-2.5 pb-3 text-xs font-medium text-bone-500">Workspace</p>
      <div className="space-y-0.5">
        {item("all", "All resumes", Archive, counts.all)}
        {item("unfiled", "Unfiled", Inbox, counts.unfiled)}
      </div>

      <div className="mt-5 flex items-center justify-between px-2.5">
        <p className="label mb-0">Folders</p>
        <button onClick={onNewFolder} className="text-bone-500 hover:text-silver-300" aria-label="New folder" title="New folder">
          <FolderPlus className="size-4" />
        </button>
      </div>

      <div className="mt-2 space-y-0.5">
        {folders.length === 0 ? (
          <button
            onClick={onNewFolder}
            className="w-full rounded-md border border-dashed border-ink-600 px-3 py-4 text-center text-xs text-bone-500 hover:border-silver-600 hover:text-silver-300"
          >
            Create your first folder
          </button>
        ) : (
          folders.map((folder) =>
            item(folder._id, folder.name, active === folder._id ? FolderOpen : FolderClosed, counts[folder._id] || 0, {
              folder,
              color: folder.color,
            }),
          )
        )}
      </div>

      {/* Drag and drop needs a mouse; touch users use "Move to folder" in the ⋯ menu. */}
      <p className="mt-5 px-2.5 text-[0.7rem] leading-relaxed text-bone-500 pointer-coarse:hidden">
        Tip: drag a resume onto a folder to file it.
      </p>
    </aside>
  );
};

export default FolderSidebar;
