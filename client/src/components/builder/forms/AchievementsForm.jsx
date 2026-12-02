/**
 * Builder section: achievements and activities (resume field `achievements`,
 * a list of strings — one line each): awards, hackathons, rankings,
 * leadership roles, volunteering. Especially useful for fresher resumes.
 * Rendered by ResumeBuilder.
 */
import { Trophy, Trash2 } from "lucide-react";
import { AddButton, EmptyState, MoveButtons, SectionHeader } from "../FormParts";
import { moveItem, removeWithUndo } from "../listHelpers";

const MAX_ITEMS = 50; // same limit as the server

const EXAMPLES = {
  fresher: "e.g. Won 1st place at the Smart India Hackathon 2024 (team of 6)",
  standard: "e.g. Speaker at JSConf 2024 · Employee of the Quarter, Q3 2023",
};

const AchievementsForm = ({ data = [], onChange, fresher }) => {
  const full = data.length >= MAX_ITEMS;
  const add = () => !full && onChange([...data, ""]);
  const update = (index, value) => onChange(data.map((item, i) => (i === index ? value : item)));

  return (
    <div className="space-y-6">
      <SectionHeader
        title={fresher ? "Achievements & Activities" : "Achievements"}
        description={
          fresher
            ? "Awards, hackathons, ranks, clubs, sports and volunteering — one per line."
            : "Awards, talks, publications or recognition — one per line."
        }
        action={
          <AddButton onClick={add} disabled={full} title={full ? `You can add up to ${MAX_ITEMS} achievements` : undefined}>
            Add achievement
          </AddButton>
        }
      />

      {data.length > 0 ? (
        <ul className="space-y-2">
          {/* Plain strings have no id, so entries are keyed by position. */}
          {data.map((item, i) => (
            <li key={i} className="flex items-start gap-2">
              <span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-accent-500" />
              <textarea
                rows={2}
                className="field flex-1"
                aria-label={`Achievement ${i + 1}`}
                placeholder={EXAMPLES[fresher ? "fresher" : "standard"]}
                value={item}
                onChange={(e) => update(i, e.target.value.replace(/\n/g, " "))}
              />
              <div className="mt-1 flex items-center gap-0.5">
                {data.length > 1 && (
                  <MoveButtons index={i} count={data.length} name={`achievement ${i + 1}`} onMove={(from, to) => onChange(moveItem(data, from, to))} />
                )}
                <button
                  type="button"
                  onClick={() => removeWithUndo({ list: data, index: i, onChange, name: `Achievement ${i + 1}` })}
                  className="rounded p-1 text-bone-700 transition-colors hover:text-accent-300 focus-visible:outline-2 focus-visible:outline-accent-500"
                  aria-label={`Remove achievement ${i + 1}`}
                  title="Remove"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={Trophy}
          title="No achievements added yet"
          hint={fresher ? "Hackathons, academic ranks, club roles and volunteering all count." : "Optional — add anything that sets you apart."}
        />
      )}
    </div>
  );
};

export default AchievementsForm;
