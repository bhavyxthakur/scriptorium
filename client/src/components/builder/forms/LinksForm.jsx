/**
 * Builder: extra hyperlinks (resume field `links`, a list of { label, url }),
 * shown under the personal details. Every template renders them with the
 * contact details, and they stay clickable in the downloaded PDF.
 *
 * Links are checked with the same rule the templates use (configs/links.js):
 * a link that could not be opened safely is flagged here, and the server
 * drops it on save. Rendered by ResumeBuilder in the "Personal" step.
 */
import { Link2, Trash2 } from "lucide-react";
import { toHref } from "../../../configs/links";
import { AddButton, MoveButtons } from "../FormParts";
import { entryKey, moveItem, newUid, removeWithUndo } from "../listHelpers";

// One-click starting points for common links.
const SUGGESTIONS = ["Portfolio", "LeetCode", "HackerRank", "Kaggle", "Behance", "Dribbble", "Medium", "Publication"];
const MAX_LINKS = 20; // same limit as the server

const LinksForm = ({ data = [], onChange }) => {
  const full = data.length >= MAX_LINKS;
  const add = (label = "") => !full && onChange([...data, { uid: newUid(), label, url: "" }]);
  const update = (index, field, value) => onChange(data.map((link, i) => (i === index ? { ...link, [field]: value } : link)));

  const unused = SUGGESTIONS.filter((s) => !data.some((link) => link.label.trim().toLowerCase() === s.toLowerCase()));

  return (
    <div className="space-y-4 border-t border-ink-700 pt-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h4 className="flex items-center gap-2 font-medium text-bone-50">
            <Link2 className="size-4" /> Links
          </h4>
          <p className="mt-1 text-sm text-bone-500">
            Portfolio, coding profiles, publications… Shown with your contact details and clickable in the PDF.
          </p>
        </div>
        <AddButton onClick={() => add()} disabled={full} title={full ? `You can add up to ${MAX_LINKS} links` : undefined}>
          Add link
        </AddButton>
      </div>

      {data.length > 0 && (
        <div className="space-y-3">
          {data.map((link, i) => {
            const broken = link.url.trim() && !toHref(link.url);
            return (
              <div key={entryKey(link, i)} className="grid gap-2 sm:grid-cols-[10rem_1fr_auto]">
                <input
                  className="field"
                  placeholder="Label, e.g. Portfolio"
                  aria-label={`Link ${i + 1} label`}
                  value={link.label}
                  maxLength={40}
                  onChange={(e) => update(i, "label", e.target.value)}
                />
                <div>
                  <input
                    className={`field ${broken ? "border-accent-500" : ""}`}
                    placeholder="https://… or yoursite.com"
                    aria-label={`Link ${i + 1} address`}
                    type="url"
                    value={link.url}
                    onChange={(e) => update(i, "url", e.target.value)}
                  />
                  {broken && <p className="mt-1 text-xs text-accent-300">Only web, email and phone links can be used.</p>}
                </div>
                <div className="flex items-start gap-0.5 justify-self-start pt-1">
                  {data.length > 1 && (
                    <MoveButtons index={i} count={data.length} name={`link ${i + 1}`} onMove={(from, to) => onChange(moveItem(data, from, to))} />
                  )}
                  <button
                    type="button"
                    onClick={() => removeWithUndo({ list: data, index: i, onChange, name: `Link ${i + 1}` })}
                    className="rounded p-1 text-bone-700 transition-colors hover:text-accent-300 focus-visible:outline-2 focus-visible:outline-accent-500"
                    aria-label={`Remove link ${i + 1}`}
                    title="Remove"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {unused.length > 0 && !full && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-bone-700">Quick add:</span>
          {unused.map((label) => (
            <button key={label} type="button" onClick={() => add(label)} className="chip hover:border-ink-500 hover:text-bone-100">
              + {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default LinksForm;
