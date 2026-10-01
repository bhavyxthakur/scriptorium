/**
 * Landing page: AI Enhancer section (anchor #enhancer) — a three-step
 * explanation beside a static mock-up of an analysis. Rendered by pages/Home.
 */
import { ArrowRight, Check, X } from "lucide-react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import ScoreRing from "../ui/ScoreRing";

const STEPS = [
  {
    title: "Add the job description",
    text: "This step is optional. Paste a job posting to measure your resume against that exact role.",
  },
  {
    title: "Get a detailed review",
    text: "An overall score, section-by-section feedback, strengths, weaknesses and missing keywords.",
  },
  {
    title: "Apply the rewrites you want",
    text: "Compare the original and the improved wording side by side. Accept, dismiss or undo each one, then save.",
  },
];

const EnhancerSpotlight = () => {
  const { user } = useSelector((state) => state.auth);
  return (
    <section id="enhancer" className="scroll-mt-20 border-y border-ink-700 bg-ink-900/50 py-24">
      <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 md:px-8 lg:grid-cols-2">
        <div>
          <p className="eyebrow">AI Enhancer</p>
          <h2 className="heading mt-3 text-3xl sm:text-4xl">Know exactly what to improve</h2>
          <p className="mt-4 max-w-lg text-lg text-bone-300">
            The Enhancer reviews your resume like an experienced recruiter would, and then rewrites
            the weak parts for you.
          </p>

          <ol className="mt-10 space-y-6">
            {STEPS.map((step, i) => (
              <li key={step.title} className="flex gap-4">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-ink-800 text-xs font-semibold text-bone-100 ring-1 ring-ink-600">
                  {i + 1}
                </span>
                <div>
                  <h3 className="font-medium text-bone-50">{step.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-bone-500">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>

          <Link to={user ? "/app" : "/signup"} className="btn btn-primary btn-lg mt-10">
            Try the Enhancer <ArrowRight className="size-4" />
          </Link>
        </div>

        {/* Illustrative mock of the Enhancer screen (the buttons are inert spans) */}
        <div className="panel p-6 sm:p-7">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-bone-100">Analysis</p>
            <span className="chip">Software Engineer · Acme</span>
          </div>

          <div className="mt-6 flex justify-around border-b border-ink-700 pb-6">
            <ScoreRing value={86} label="Resume score" size="size-24" />
            <ScoreRing value={72} label="Job match" size="size-24" />
          </div>

          <div className="mt-5">
            <p className="label">Missing keywords</p>
            <div className="flex flex-wrap gap-2">
              {["Kubernetes", "CI/CD", "gRPC", "Observability"].map((k) => (
                <span key={k} className="chip chip-accent">+ {k}</span>
              ))}
            </div>
          </div>

          <div className="mt-5 rounded-lg border border-ink-700 bg-ink-950 p-4">
            <p className="text-xs font-medium text-bone-500">Suggested rewrite · Experience</p>
            <p className="mt-2 text-sm text-bone-700 line-through">Worked on the billing dashboard with the team.</p>
            <p className="mt-2 border-l-2 border-accent-500 pl-3 text-sm text-bone-100">
              Led a 5-engineer rebuild of the billing dashboard in React, cutting support tickets by
              31% within two quarters.
            </p>
            <div className="mt-4 flex gap-2">
              <span className="btn btn-primary btn-sm pointer-events-none">
                <Check className="size-3.5" /> Accept
              </span>
              <span className="btn btn-ghost btn-sm pointer-events-none">
                <X className="size-3.5" /> Dismiss
              </span>
            </div>
          </div>
          <p className="mt-4 text-center text-xs text-bone-700">Example analysis</p>
        </div>
      </div>
    </section>
  );
};

export default EnhancerSpotlight;
