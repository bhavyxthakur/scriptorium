/**
 * Builder section: skills (resume field `skills`, an array of strings), edited
 * as removable chips. Rendered by ResumeBuilder. The Enhancer can also add
 * skills from its "missing keywords".
 */
import { Plus, Sparkles, X } from "lucide-react";
import { useId, useState } from "react";
import { EmptyState, SectionHeader } from "../FormParts";

const SkillsForm = ({ data = [], onChange }) => {
  const [newSkill, setNewSkill] = useState("");
  const inputId = useId();

  const addSkill = () => {
    // Allow "React, Node.js, SQL" to add several at once, skipping blanks and
    // duplicates — case-insensitively, both against skills already in the list
    // and within this entry ("React, react" adds React once, first spelling kept).
    const seen = new Set(data.map((d) => d.toLowerCase()));
    const incoming = [];
    for (const raw of newSkill.split(",")) {
      const skill = raw.trim();
      const key = skill.toLowerCase();
      if (!skill || seen.has(key)) continue;
      seen.add(key);
      incoming.push(skill);
    }
    if (incoming.length) onChange([...data, ...incoming]);
    setNewSkill("");
  };

  const removeSkill = (indexToRemove) => onChange(data.filter((_, index) => index !== indexToRemove));

  return (
    <div className="space-y-6">
      <SectionHeader title="Skills" description="Technical and soft skills — separate several with commas." />

      <label htmlFor={inputId} className="sr-only">
        Add skills (separate several with commas)
      </label>
      <div className="flex gap-2">
        <input
          id={inputId}
          type="text"
          placeholder="e.g. TypeScript, Leadership, SQL"
          className="field flex-1"
          onChange={(e) => setNewSkill(e.target.value)}
          value={newSkill}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addSkill();
            }
          }}
        />
        <button type="button" onClick={addSkill} disabled={!newSkill.trim()} className="btn btn-primary">
          <Plus className="size-4" /> Add
        </button>
      </div>

      {data.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {data.map((skill, index) => (
            <span key={skill + index} className="chip chip-strong py-1 pl-3 pr-1.5 text-sm">
              {skill}
              <button
                type="button"
                onClick={() => removeSkill(index)}
                className="rounded-full p-0.5 hover:bg-silver-500/20"
                aria-label={`Remove ${skill}`}
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      ) : (
        <EmptyState icon={Sparkles} title="No skills added yet" hint="Add them above — press Enter after each." />
      )}

      <p className="rounded-md border border-ink-700 bg-ink-900/60 p-3 text-xs leading-relaxed text-bone-500">
        <span className="font-medium text-bone-300">Tip:</span> 8–12 skills is the sweet spot. Run the AI Enhancer with a job
        description to discover missing keywords you can add in one click.
      </p>
    </div>
  );
};

export default SkillsForm;
