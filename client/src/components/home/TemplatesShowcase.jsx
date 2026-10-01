/**
 * Landing page: templates section (anchor #templates). Renders four real
 * templates with the sample resume and lets visitors try accent colours and
 * fonts on them (a subset of the presets in configs/design.js).
 * Rendered by pages/Home.
 */
import { useState } from "react";
import ScaledResume from "../resume/ScaledResume";
import { ACCENTS, FONTS, TEMPLATES } from "../../configs/design";
import { SAMPLE_RESUME } from "../../configs/sampleResume";

// Template ids to show; each must exist in TEMPLATES.
const FEATURED =["classic", "modern", "modernProTemplate", "minimalist"];

const TemplatesShowcase = () => {
  const [accent, setAccent] = useState(ACCENTS[1].value);
  const [font, setFont] = useState("inter");

  return (
    <section id="templates" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-24 md:px-8">
      <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
        <div className="max-w-xl">
          <p className="eyebrow">Templates</p>
          <h2 className="heading mt-3 text-3xl sm:text-4xl">Make it look the way you want</h2>
          <p className="mt-4 text-lg text-bone-300">
            These are the real templates, rendered live. Pick a colour and a font to preview them.
          </p>
        </div>

        <div className="panel space-y-4 p-4">
          <div>
            <p className="label">Accent colour</p>
            <div className="flex flex-wrap gap-2">
              {ACCENTS.slice(0, 8).map((c) => (
                <button
                  key={c.value}
                  onClick={() => setAccent(c.value)}
                  title={c.name}
                  aria-label={c.name}
                  className={`size-6 rounded-full ring-offset-2 ring-offset-ink-900 transition ${
                    accent === c.value ? "ring-2 ring-bone-50" : "ring-1 ring-ink-500 hover:ring-bone-500"
                  }`}
                  style={{ background: c.value }}
                />
              ))}
            </div>
          </div>
          <div>
            <p className="label">Font</p>
            <div className="flex flex-wrap gap-1.5">
              {FONTS.slice(0, 6).map((f) => (
                <button
                  key={f.id}
                  onClick={() => setFont(f.id)}
                  className={`chip transition ${font === f.id ? "chip-strong" : "hover:border-ink-500"}`}
                  style={{ fontFamily: f.stack }}
                >
                  {f.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-12 grid grid-cols-2 gap-5 lg:grid-cols-4">
        {FEATURED.map((id) => {
          const t = TEMPLATES.find((tpl) => tpl.id === id);
          return (
            <figure key={id} className="group">
              <div className="overflow-hidden rounded-lg ring-1 ring-ink-600 transition duration-200 group-hover:ring-bone-500">
                <ScaledResume data={SAMPLE_RESUME} template={id} accentColor={accent} fontFamily={font} />
              </div>
              <figcaption className="mt-3">
                <p className="text-sm font-medium text-bone-50">{t.name}</p>
                <p className="text-xs text-bone-500">{t.description}</p>
              </figcaption>
            </figure>
          );
        })}
      </div>
    </section>
  );
};

export default TemplatesShowcase;
