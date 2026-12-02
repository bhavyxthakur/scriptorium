/**
 * The two ways the Workspace lists a resume: ResumeCard (grid view, with a
 * live thumbnail) and ResumeRow (list view, a table row). Both open the
 * builder on click or Enter/Space (they are focusable links for keyboard
 * users), can be dragged onto a sidebar folder, and have a "⋯" menu.
 *
 * `actions` is the handler map from the Workspace page (open, enhance,
 * rename, duplicate, move, toggleVisibility, copyLink, viewPublic, remove).
 */
import { Copy, ExternalLink, FileText, FolderInput, Globe, Link2, Lock, Pencil, PenLine, Sparkles, Trash2 } from "lucide-react";
import Menu from "../ui/Menu";
import ScaledResume from "../resume/ScaledResume";
import { getTemplate } from "../../configs/design";
import { DRAG_TYPE, relativeTime } from "./helpers";

// Menu entries shared by card and row. The share-link entries only appear for public resumes.
const buildMenu = (resume, actions) => [
  { label: "Open in builder", icon: PenLine, onClick: () => actions.open(resume) },
  { label: "Enhance with AI", icon: Sparkles, onClick: () => actions.enhance(resume) },
  { label: "Rename", icon: Pencil, onClick: () => actions.rename(resume) },
  { label: "Duplicate", icon: Copy, onClick: () => actions.duplicate(resume) },
  { label: "Move to folder", icon: FolderInput, onClick: () => actions.move(resume) },
  {
    label: resume.public ? "Make private" : "Make public",
    icon: resume.public ? Lock : Globe,
    onClick: () => actions.toggleVisibility(resume),
  },
  { label: "Copy share link", icon: Link2, onClick: () => actions.copyLink(resume), hidden: !resume.public },
  { label: "View public page", icon: ExternalLink, onClick: () => actions.viewPublic(resume), hidden: !resume.public },
  { label: "Delete", icon: Trash2, onClick: () => actions.remove(resume), danger: true },
];

// Makes a card/row open the builder by mouse *and* keyboard: focusable, exposed
// as a link, and activated with Enter or Space. Keys pressed inside the nested
// "⋯" menu bubble up here too, so only keys aimed at the card/row itself count
// (the menu already stops its clicks from reaching onClick).
const openProps = (resume, actions) => ({
  role: "link",
  tabIndex: 0,
  "aria-label": `Open “${resume.title || "Untitled Resume"}” in the builder`,
  onClick: () => actions.open(resume),
  onKeyDown: (e) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault(); // Space would otherwise scroll the page
      actions.open(resume);
    }
  },
});

// Makes an element draggable, carrying the resume id under DRAG_TYPE for FolderSidebar to read on drop.
const dragProps = (resume) => ({
  draggable: true,
  onDragStart: (e) => {
    e.dataTransfer.setData(DRAG_TYPE, resume._id);
    e.dataTransfer.effectAllowed = "move";
  },
});

// Coloured dot + folder name chip; renders nothing for unfiled resumes.
const FolderTag = ({ folder }) =>
  folder ? (
    <span className="chip max-w-full truncate text-[0.7rem]">
      <span className="size-1.5 shrink-0 rounded-full" style={{ background: folder.color }} />
      <span className="truncate">{folder.name}</span>
    </span>
  ) : null;

// `folder` is passed only when the tag should be shown (the "All resumes" view).
export const ResumeCard = ({ resume, folder, actions }) => (
  <article
    {...dragProps(resume)}
    {...openProps(resume, actions)}
    className="group cursor-pointer rounded-md outline-offset-4 animate-rise"
  >
    <div className="relative transition duration-300 group-hover:-translate-y-1 group-focus-visible:-translate-y-1">
      <div className="relative overflow-hidden rounded-md ring-1 ring-ink-600 transition group-hover:ring-bone-500 group-focus-visible:ring-bone-500">
        <ScaledResume data={resume} />
        <div className="absolute inset-x-0 bottom-0 h-1/3 bg-linear-to-t from-black/40 to-transparent opacity-0 transition group-hover:opacity-100" />
      </div>
      <div className="absolute right-2 top-2 rounded-md bg-ink-950/85 opacity-0 backdrop-blur transition group-hover:opacity-100 group-focus-visible:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100">
        <Menu items={buildMenu(resume, actions)} />
      </div>
      <span className={`absolute bottom-2 left-2 chip bg-ink-950/85 text-[0.65rem] backdrop-blur ${resume.public ? "chip-strong" : ""}`}>
        {resume.public ? <Globe className="size-3" /> : <Lock className="size-3" />}
        {resume.public ? "Public" : "Private"}
      </span>
    </div>
    <div className="mt-3 px-0.5">
      <h3 className="truncate text-sm font-medium text-bone-50">
        {resume.title}
      </h3>
      <p className="mt-0.5 truncate text-xs text-bone-500">
        {getTemplate(resume.template).name} · edited {relativeTime(resume.updatedAt)}
      </p>
      {folder && (
        <div className="mt-2">
          <FolderTag folder={folder} />
        </div>
      )}
    </div>
  </article>
);

export const ResumeRow = ({ resume, folder, actions }) => (
  <tr
    {...dragProps(resume)}
    {...openProps(resume, actions)}
    className="group cursor-pointer border-b border-ink-700/70 outline-offset-[-2px] transition-colors last:border-0 hover:bg-ink-800/70 focus-visible:bg-ink-800/70"
  >
    <td className="py-3 pl-4 pr-3">
      <div className="flex items-center gap-3">
        <FileText className="size-4 shrink-0 text-bone-500" />
        <span className="truncate text-sm text-bone-100 group-hover:text-silver-200">{resume.title}</span>
      </div>
    </td>
    <td className="hidden px-3 md:table-cell">{folder ? <FolderTag folder={folder} /> : <span className="text-xs text-bone-500">Unfiled</span>}</td>
    <td className="hidden px-3 text-sm text-bone-500 lg:table-cell">{getTemplate(resume.template).name}</td>
    <td className="hidden px-3 text-sm text-bone-500 sm:table-cell">{relativeTime(resume.updatedAt)}</td>
    <td className="px-3">
      {resume.public ? (
        <span className="chip chip-strong text-[0.65rem]"><Globe className="size-3" /> Public</span>
      ) : (
        <span className="chip text-[0.65rem]"><Lock className="size-3" /> Private</span>
      )}
    </td>
    <td className="py-2 pr-3 text-right">
      <Menu items={buildMenu(resume, actions)} />
    </td>
  </tr>
);
