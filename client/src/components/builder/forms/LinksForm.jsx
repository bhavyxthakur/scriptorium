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
import { AddButton } from "../FormParts";

// One-click starting points for common links.
const SUGGESTIONS = ["Portfolio", "LeetCode", "HackerRank", "Kaggle", "Behance", "Dribbble", "Medium", "Publication"];
const MAX_LINKS = 20; // same limit as the server

const LinksForm = ({ data = [], onChange }) => {
  const add = (label = "") => data.length < MAX_LINKS && onChange([...data, { label, url: "" }]);
  const update = (index, field, value) => onChange(data.map((link, i) => (i === index ? { ...link, [field]: value } : link)));
  const remove = (index) => onChange(data.filter((_, i) => i !== index));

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
        <AddButton onClick={() => add()}>Add link</AddButton>
      </div>

      {data.length > 0 && (
        <div className="space-y-3">
          {data.map((link, i) => {
            const broken = link.url.trim() && !toHref(link.url);
            return (
              <div key={i} className="grid gap-2 sm:grid-cols-[10rem_1fr_auto]">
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
                <button
                  type="button"
                  onClick={() => remove(i)}
                  className="justify-self-start rounded p-2 text-bone-700 transition-colors hover:text-accent-300"
                  aria-label={`Remove link ${i + 1}`}
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {unused.length > 0 && data.length < MAX_LINKS && (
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
