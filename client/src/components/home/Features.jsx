/**
 * Landing page: features grid (anchor #features) — one card per product
 * area, with the flagship AI Enhancer highlighted. Rendered by pages/Home.
 */
import { Check, FilePenLine, FolderTree, Palette, Sparkles } from "lucide-react";

// Marketing copy. The counts quoted in "Custom Templates" mirror the registry
// in configs/design.js and must be updated by hand if it changes.
const FEATURES = [
  {
    n: "01",
    icon: FilePenLine,
    title: "Resume Builder",
    subtitle: "Create new resumes, or upload and edit existing ones.",
    points: [
      "Guided editor, with a fresher / student option",
      "Upload a PDF and the AI fills in every section",
      "Live preview while you type",
      "One-click PDF download with clickable links, and a shareable public link",
    ],
  },
  {
    n: "02",
    icon: Sparkles,
    title: "AI Resume Enhancer",
    subtitle: "A recruiter-grade review of your resume in seconds.",
    flagship: true,
    points: [
      "Overall score out of 100, plus a score for each section",
      "Job-description match with missing keywords",
      "Line-by-line rewrites you accept or dismiss",
      "One-click enhancement inside the editor",
    ],
  },
  {
    n: "03",
    icon: Palette,
    title: "Custom Templates",
    subtitle: "Choose the template, colour, style and font.",
    points: [
      "12 templates, including ATS-friendly and fresher layouts",
      "12 preset accent colours, or any custom colour",
      "16 typefaces, from serif to monospace",
      "Change the design without retyping anything",
    ],
  },
  {
    n: "04",
    icon: FolderTree,
    title: "Organised Workspace",
    subtitle: "Every resume and version in one place.",
    points: [
      "Folders for roles, companies or applications",
      "Duplicate a resume to tailor versions",
      "Search, sort, and grid or list views",
      "Drag and drop to file, saved in the cloud",
    ],
  },
];

const Features = () => {
  return (
    <section id="features" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-24 md:px-8">
      <div className="max-w-2xl">
        <p className="eyebrow">Features</p>
        <h2 className="heading mt-3 text-3xl sm:text-4xl">Everything you need, in one workspace</h2>
        <p className="mt-4 text-lg text-bone-300">
          Four tools that cover the whole process: writing, reviewing, designing and organising.
        </p>
      </div>

      <div className="mt-14 grid gap-5 md:grid-cols-2">
        {FEATURES.map(({ n, icon: Icon, title, subtitle, points, flagship }) => (
          <article key={n} className={`panel p-7 ${flagship ? "panel-accent" : ""}`}>
            <div className="flex items-start justify-between">
              <div className={`grid size-10 place-items-center rounded-lg ${flagship ? "bg-accent-600 text-white" : "bg-ink-800 text-bone-100 ring-1 ring-ink-600"}`}>
                <Icon className="size-5" />
              </div>
              <div className="flex items-center gap-3">
                {flagship && <span className="chip chip-accent">Flagship</span>}
                <span className="text-sm tabular-nums text-bone-700">{n}</span>
              </div>
            </div>

            <h3 className="heading mt-5 text-xl">{title}</h3>
            <p className="mt-1 text-bone-500">{subtitle}</p>

            <ul className="mt-6 space-y-2.5 border-t border-ink-700 pt-6">
              {points.map((point) => (
                <li key={point} className="flex items-start gap-2.5 text-sm text-bone-300">
                  <Check className={`mt-0.5 size-4 shrink-0 ${flagship ? "text-accent-500" : "text-bone-500"}`} />
                  {point}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </section>
  );
};

export default Features;
