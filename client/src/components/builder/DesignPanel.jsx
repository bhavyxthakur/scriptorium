/**
 * Slide-over design panel opened from the ResumeBuilder toolbar and preview.
 *
 * Choices (accent colour, typeface, template) are applied to the builder's
 * working copy via onChange, so the live preview updates instantly; like any
 * other edit they are persisted only when the resume is saved. Template
 * choices are previewed with the user's own content via ScaledResume.
 * Options come from the design registry in configs/design.js.
 */
import { Check, XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import ScaledResume from "../resume/ScaledResume";
import { ACCENTS, FONTS, TEMPLATES } from "../../configs/design";

// <input type="color"> only accepts a full "#rrggbb" value.
const isHex = (v) => /^#[0-9a-f]{6}$/i.test(v);

// Canonical stored form of a typed colour: "#abc" / "#AABBCC" → "#aabbcc".
// Returns null for anything that isn't a 3- or 6-digit hex colour.
const normalizeHex = (v) => {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v.trim());
  if (!m) return null;
  const digits = m[1].length === 3 ? [...m[1]].map((d) => d + d).join("") : m[1];
  return `#${digits.toLowerCase()}`;
};

const DesignPanel = ({ data, onChange, onClose }) => {
  const panelRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Modal focus handling: move focus into the panel when it opens, keep Tab
  // inside it while open, and give focus back to whatever opened it (the
  // toolbar's Design button or the preview's "Change design") on close.
  useEffect(() => {
    const opener = document.activeElement;
    panelRef.current?.focus();
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  const trapTab = (e) => {
    if (e.key !== "Tab" || !panelRef.current) return;
    const focusable = [...panelRef.current.querySelectorAll("button, input, [href], [tabindex]:not([tabindex='-1'])")].filter(
      (el) => !el.disabled && el.offsetParent !== null,
    );
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === panelRef.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const accent = data.accent_color;

  // The hex box keeps its own text so half-typed or invalid values ("#12",
  // "zzz") stay in the box without ever reaching the resume; only a valid
  // colour is passed to onChange.
  const [hexText, setHexText] = useState(accent || "");
  const [syncedAccent, setSyncedAccent] = useState(accent);
  // Resync when the accent changes elsewhere (a swatch or the native picker).
  // Skipped when the text already means that colour, so typing "#abc" isn't
  // rewritten to "#aabbcc" under the cursor.
  if (accent !== syncedAccent) {
    setSyncedAccent(accent);
    if (normalizeHex(hexText) !== accent?.toLowerCase()) setHexText(accent || "");
  }
  const hexValid = normalizeHex(hexText) !== null;

  return (
    <div className="fixed inset-0 z-50 print:hidden" role="dialog" aria-modal="true" aria-label="Design" onKeyDown={trapTab}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" onClick={onClose} />
      <aside
        ref={panelRef}
        tabIndex={-1}
        className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col border-l border-ink-700 bg-ink-900 shadow-2xl outline-none animate-rise"
      >
        <div className="flex items-center justify-between border-b border-ink-700 px-6 py-5">
          <div>
            <h2 className="heading text-lg">Design</h2>
          </div>
          <button type="button" onClick={onClose} className="text-bone-500 hover:text-silver-300" aria-label="Close design panel">
            <XIcon className="size-5" />
          </button>
        </div>

        <div className="flex-1 space-y-9 overflow-y-auto px-6 py-6">
          {/* Accent */}
          <section>
            <p className="label">Accent colour</p>
            <div className="grid grid-cols-6 gap-3">
              {ACCENTS.map((c) => (
                <button
                  key={c.value}
                  onClick={() => onChange({ accent_color: c.value })}
                  title={c.name}
                  aria-label={c.name}
                  className={`grid aspect-square place-items-center rounded-full ring-offset-2 ring-offset-ink-900 transition ${
                    accent?.toLowerCase() === c.value ? "ring-2 ring-silver-400" : "ring-1 ring-ink-600 hover:ring-silver-700"
                  }`}
                  style={{ background: c.value }}
                >
                  {accent?.toLowerCase() === c.value && <Check className="size-4 text-white drop-shadow" />}
                </button>
              ))}
            </div>
            <div className="mt-4 flex items-center gap-3">
              {/* Native picker; falls back to the default accent while the hex field holds a partial value. */}
              <input
                type="color"
                value={isHex(accent) ? accent : "#7a1a28"}
                onChange={(e) => onChange({ accent_color: e.target.value })}
                className="h-9 w-12 cursor-pointer rounded border border-ink-600 bg-ink-900 p-1"
                aria-label="Custom colour"
              />
              {/* Free-text hex entry; a missing leading "#" is added automatically.
                  Applied only once it is a valid #rgb / #rrggbb colour. */}
              <input
                className={`field w-32 font-mono uppercase ${hexValid ? "" : "border-accent-500"}`}
                value={hexText}
                maxLength={7}
                onChange={(e) => {
                  const v = e.target.value.startsWith("#") ? e.target.value : `#${e.target.value}`;
                  setHexText(v);
                  const hex = normalizeHex(v);
                  if (hex) onChange({ accent_color: hex });
                }}
                aria-label="Hex colour"
                aria-invalid={!hexValid}
                aria-describedby={hexValid ? undefined : "hex-colour-hint"}
              />
              <span className="text-xs text-bone-700">Any custom colour</span>
            </div>
            {!hexValid && (
              <p id="hex-colour-hint" className="mt-2 text-xs text-accent-400">
                Enter a hex colour like #1E3A8A or #E53.
              </p>
            )}
          </section>

          {/* Typeface */}
          <section>
            <p className="label">Typeface</p>
            <div className="grid grid-cols-2 gap-2">
              {FONTS.map((f) => {
                const selected = (data.font_family || "inter") === f.id;
                return (
                  <button
                    key={f.id}
                    onClick={() => onChange({ font_family: f.id })}
                    className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2.5 text-left transition-colors ${
                      selected ? "border-silver-500/60 bg-silver-500/10" : "border-ink-700 hover:bg-ink-800"
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-base text-bone-50" style={{ fontFamily: f.stack }}>
                        {f.name}
                      </span>
                      <span className="text-[0.7rem] text-bone-500">{f.style}</span>
                    </span>
                    {selected && <Check className="size-4 shrink-0 text-accent-500" />}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Template */}
          <section>
            <p className="label">Template</p>
            <div className="grid grid-cols-2 gap-4">
              {TEMPLATES.map((t) => {
                const selected = data.template === t.id;
                return (
                  <button key={t.id} onClick={() => onChange({ template: t.id })} className="group text-left">
                    <div
                      className={`relative overflow-hidden rounded ring-offset-2 ring-offset-ink-900 transition ${
                        selected ? "ring-2 ring-silver-400" : "ring-1 ring-ink-600 group-hover:ring-silver-700"
                      }`}
                    >
                      <ScaledResume data={data} template={t.id} />
                      {selected && (
                        <span className="absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-accent-600">
                          <Check className="size-3 text-white" />
                        </span>
                      )}
                    </div>
                    <p className={`mt-2 text-xs font-medium ${selected ? "text-bone-50" : "text-bone-300"}`}>
                      {t.name}
                    </p>
                    <p className="text-[0.7rem] leading-snug text-bone-700">{t.description}</p>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        <div className="border-t border-ink-700 px-6 py-4">
          <button onClick={onClose} className="btn btn-primary w-full">
            Done
          </button>
        </div>
      </aside>
    </div>
  );
};

export default DesignPanel;
