/**
 * Landing page: workspace section (anchor #workspace) — a static mock-up of
 * the folder/file view beside a list of benefits. Rendered by pages/Home.
 */
import { Check, Copy, FileText, Folder, FolderOpen, Search } from "lucide-react";

// Illustrative data for the mock-up only.
const FOLDERS = [
  { name: "Software roles", count: 4, open: true },
  { name: "Internships", count: 2 },
  { name: "Research positions", count: 1 },
];

const FILES = [
  { name: "Frontend Engineer — Acme", meta: "Executive · edited today", tag: "Tailored" },
  { name: "Frontend Engineer — Base", meta: "Classic · edited 3 days ago", tag: "Original" },
  { name: "Full-stack — Northwind", meta: "Modern · edited last week" },
  { name: "Platform Engineer", meta: "Corporate ATS · edited last month" },
];

const WorkspaceShowcase = () => {
  return (
    <section id="workspace" className="scroll-mt-20 border-y border-ink-700 bg-ink-900/50 py-24">
      <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 md:px-8 lg:grid-cols-2">
        {/* Illustrative mock of the workspace */}
        <div className="panel order-2 overflow-hidden lg:order-1">
          <div className="flex items-center gap-2 border-b border-ink-700 px-4 py-3">
            <div className="flex flex-1 items-center gap-2 rounded-md border border-ink-700 bg-ink-950 px-3 py-1.5 text-xs text-bone-700">
              <Search className="size-3.5" /> Search resumes…
            </div>
          </div>
          <div className="grid grid-cols-5">
            <div className="col-span-2 space-y-0.5 border-r border-ink-700 p-3 text-sm">
              <p className="px-2 pb-1 pt-1 text-xs font-medium text-bone-500">Folders</p>
              {FOLDERS.map((f) => (
                <div
                  key={f.name}
                  className={`flex items-center gap-2 rounded-md px-2 py-1.5 ${
                    f.open ? "bg-ink-800 text-bone-50" : "text-bone-300"
                  }`}
                >
                  {f.open ? <FolderOpen className="size-4 text-accent-500" /> : <Folder className="size-4 text-bone-500" />}
                  <span className="truncate">{f.name}</span>
                  <span className="ml-auto text-xs text-bone-700">{f.count}</span>
                </div>
              ))}
            </div>
            <div className="col-span-3 divide-y divide-ink-700">
              {FILES.map((f) => (
                <div key={f.name} className="flex items-center gap-3 px-4 py-3">
                  <FileText className="size-4 shrink-0 text-bone-500" />
                  <div className="min-w-0">
                    <p className="truncate text-sm text-bone-100">{f.name}</p>
                    <p className="truncate text-xs text-bone-700">{f.meta}</p>
                  </div>
                  {f.tag && (
                    <span className={`chip ml-auto shrink-0 ${f.tag === "Tailored" ? "chip-accent" : ""}`}>
                      {f.tag === "Tailored" && <Copy className="size-3" />} {f.tag}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="order-1 lg:order-2">
          <p className="eyebrow">Workspace</p>
          <h2 className="heading mt-3 text-3xl sm:text-4xl">All your resumes, organised</h2>
          <p className="mt-4 max-w-lg text-lg text-bone-300">
            Stop keeping versions of your resume scattered across your downloads folder.
          </p>
          <ul className="mt-8 space-y-3 text-bone-300">
            {[
              "Group resumes into folders by role, company or application round",
              "Duplicate any resume to tailor a version, and keep the original intact",
              "Browse live thumbnails, or switch to a compact file list",
              "Everything is saved to your account, not to local files",
            ].map((text) => (
              <li key={text} className="flex items-start gap-2.5 text-sm">
                <Check className="mt-0.5 size-4 shrink-0 text-accent-500" />
                {text}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
};

export default WorkspaceShowcase;
