/**
 * Landing page: "How it works" (anchor #how-it-works) — the whole product in
 * three steps, for visitors who want the short version before the feature
 * details. Rendered by pages/Home.
 */
import { FileUp, Sparkles, UserPlus } from "lucide-react";

const STEPS = [
  {
    icon: UserPlus,
    title: "Sign up",
    text: "Create a free account with your name and email. Your resumes are saved to it automatically.",
  },
  {
    icon: FileUp,
    title: "Build or upload",
    text: "Start from a blank resume with a guided editor, or upload your current PDF and edit the result.",
  },
  {
    icon: Sparkles,
    title: "Improve and download",
    text: "Get an AI score with suggestions, pick a template, colour and font, then download a PDF or share a link.",
  },
];

const HowItWorks = () => {
  return (
    <section id="how-it-works" className="mx-auto max-w-7xl scroll-mt-20 px-5 pt-24 md:px-8">
      <div className="max-w-2xl">
        <p className="eyebrow">How it works</p>
        <h2 className="heading mt-3 text-3xl sm:text-4xl">From blank page to finished resume in three steps</h2>
      </div>

      <ol className="mt-12 grid gap-5 md:grid-cols-3">
        {STEPS.map(({ icon: Icon, title, text }, i) => (
          <li key={title} className="panel p-6">
            <div className="flex items-center justify-between">
              <div className="grid size-10 place-items-center rounded-lg bg-ink-800 text-bone-100 ring-1 ring-ink-600">
                <Icon className="size-5" />
              </div>
              <span className="text-sm tabular-nums text-bone-700">Step {i + 1}</span>
            </div>
            <h3 className="heading mt-5 text-lg">{title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-bone-300">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
};

export default HowItWorks;
