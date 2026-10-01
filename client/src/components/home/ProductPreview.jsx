/**
 * Landing page: a mock product window under the hero — the sample resume
 * beside example AI scores, so visitors see what the app produces before
 * signing up. Purely illustrative (nothing here is interactive).
 * Rendered by pages/Home.
 */
import ScaledResume from "../resume/ScaledResume";
import { SAMPLE_RESUME } from "../../configs/sampleResume";

const ProductPreview = () => {
  return (
    <section aria-label="Example of an analysed resume" className="mx-auto max-w-5xl px-5 pt-16 md:px-8">
      <div className="panel overflow-hidden shadow-2xl shadow-black/60 animate-rise">
        <div className="flex items-center justify-between border-b border-ink-700 px-4 py-2.5">
          <div className="flex gap-1.5">
            <span className="size-2.5 rounded-full bg-ink-600" />
            <span className="size-2.5 rounded-full bg-ink-600" />
            <span className="size-2.5 rounded-full bg-ink-600" />
          </div>
          <span className="truncate px-3 text-xs text-bone-500">Senior Software Engineer — Northwind</span>
          <span className="w-10" />
        </div>
        <div className="grid gap-4 bg-ink-850 p-4 sm:grid-cols-5">
          <div className="sm:col-span-3">
            <ScaledResume data={SAMPLE_RESUME} className="paper rounded" />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:col-span-2 sm:grid-cols-1 sm:content-start">
            <div className="rounded-lg border border-ink-700 bg-ink-900 p-3">
              <p className="text-[0.7rem] text-bone-500">Resume score</p>
              <p className="mt-1 text-2xl font-semibold text-bone-50">
                86<span className="text-sm font-normal text-bone-500"> / 100</span>
              </p>
              <div className="mt-2 h-1.5 rounded-full bg-ink-700">
                <div className="h-full w-[86%] rounded-full bg-accent-500" />
              </div>
            </div>
            <div className="rounded-lg border border-ink-700 bg-ink-900 p-3">
              <p className="text-[0.7rem] text-bone-500">Job match</p>
              <p className="mt-1 text-2xl font-semibold text-bone-50">72%</p>
            </div>
            <div className="rounded-lg border border-ink-700 bg-ink-900 p-3">
              <p className="text-[0.7rem] text-bone-500">Missing keywords</p>
              <div className="mt-2 flex flex-wrap gap-1">
                {["Kubernetes", "CI/CD", "gRPC"].map((k) => (
                  <span key={k} className="chip chip-accent px-1.5 py-0 text-[0.65rem]">
                    {k}
                  </span>
                ))}
              </div>
            </div>
            <div className="rounded-lg border border-ink-700 bg-ink-900 p-3">
              <p className="text-[0.7rem] text-bone-500">Suggestion</p>
              <p className="mt-1 text-xs leading-relaxed text-bone-300">Quantify the impact of the billing redesign.</p>
            </div>
          </div>
        </div>
      </div>
      <p className="mt-3 text-center text-xs text-bone-700">Example analysis</p>
    </section>
  );
};

export default ProductPreview;
