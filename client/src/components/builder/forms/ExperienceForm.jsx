/**
 * Builder section: work experience (resume field `experience`).
 * Controlled list editor — receives the array as `data` and reports every
 * change via `onChange`, either as a new array or (for async results such as
 * AI rewrites and Undo) as an updater function of the current array. `read()`
 * returns the latest array, for checking it after an await. Each role's
 * description can be rewritten by the AI. Rendered by ResumeBuilder.
 */
import { Briefcase } from "lucide-react";
import { useId, useState } from "react";
import toast from "react-hot-toast";
import api, { errorMessage } from "../../../configs/api";
import { isMonthValue } from "../../../configs/resume";
import { AddButton, AiButton, EmptyState, Field, ItemCard, MonthField, SectionHeader } from "../FormParts";
import { actionToast, entryKey, moveItem, newUid, removeWithUndo } from "../listHelpers";

const DESCRIPTION_EXAMPLE =
  "Key responsibilities and achievements, one per line, e.g.\nBuilt the payments API used by 2M customers\nCut checkout latency by 30% by caching price lookups";

// One role's card. A component of its own so each description gets its own <label> id.
const ExperienceItem = ({ experience, index, count, generating, busy, onField, onRemove, onMove, onEnhance }) => {
  const id = useId();
  const endBeforeStart =
    !experience.is_current &&
    isMonthValue(experience.start_date) &&
    isMonthValue(experience.end_date) &&
    experience.end_date < experience.start_date;
  const missingContext = !experience.position || !experience.company;

  return (
    <ItemCard index={index} count={count} label="Role" onRemove={onRemove} onMove={onMove}>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Company">
          <input
            className="field"
            value={experience.company || ""}
            onChange={(e) => onField("company", e.target.value)}
            placeholder="Company name"
          />
        </Field>
        <Field label="Job title">
          <input
            className="field"
            value={experience.position || ""}
            onChange={(e) => onField("position", e.target.value)}
            placeholder="Job title"
          />
        </Field>
        <MonthField label="Start" value={experience.start_date} onChange={(v) => onField("start_date", v)} />
        <MonthField
          label="End"
          value={experience.end_date}
          disabled={experience.is_current}
          onChange={(v) => onField("end_date", v)}
          describedBy={endBeforeStart ? `${id}-dates` : undefined}
        />
        {endBeforeStart && (
          <p id={`${id}-dates`} className="text-xs text-accent-300 md:col-span-2">
            The end date is before the start date.
          </p>
        )}
      </div>

      <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-bone-300">
        <input
          type="checkbox"
          className="checkbox"
          checked={experience.is_current || false}
          onChange={(e) => onField("is_current", e.target.checked)}
        />
        I currently work here
      </label>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label htmlFor={`${id}-description`} className="label mb-0">
            Description
          </label>
          <AiButton
            onClick={onEnhance}
            loading={generating}
            // One enhancement at a time keeps the AI request count (and cost) down.
            disabled={missingContext || busy}
            title={missingContext ? "Add a company and job title first" : undefined}
          />
        </div>
        <textarea
          id={`${id}-description`}
          rows={5}
          className="field"
          value={experience.description || ""}
          onChange={(e) => onField("description", e.target.value)}
          placeholder={DESCRIPTION_EXAMPLE}
          aria-describedby={`${id}-description-hint`}
        />
        <p id={`${id}-description-hint`} className="mt-1 text-xs text-bone-700">
          One achievement per line — each line becomes a bullet.
        </p>
      </div>
    </ItemCard>
  );
};

const ExperienceForm = ({ data = [], onChange, read, fresher }) => {
  const [generatingKey, setGeneratingKey] = useState(null); // key of the role being enhanced, null = none

  const addExperience = () =>
    onChange([
      ...data,
      { uid: newUid(), company: "", position: "", start_date: "", end_date: "", description: "", is_current: false },
    ]);

  // Immutable update of one field of one entry.
  const updateExperience = (index, field, value) => {
    const updated = [...data];
    updated[index] = { ...updated[index], [field]: value };
    onChange(updated);
  };

  // Ask the AI to polish one role's description, giving it the job title and
  // company as context. The role is found again by its key afterwards (it may
  // have been moved or removed meanwhile), and the rewrite is applied only if
  // the description still reads exactly as sent — text typed during the
  // request is never overwritten. The success toast offers Undo.
  const generateDescription = async (experience) => {
    const key = entryKey(experience);
    const sent = experience.description || "";
    setGeneratingKey(key);
    const prompt = `enhance this job description ${sent} for the position of ${experience.position} at ${experience.company}.`;

    try {
      const { data: res } = await api.post("/api/ai/enhance-job-desc", { userContent: prompt });
      const improved = res.enhancedContent;
      const currentText = () => {
        const item = (read?.() ?? data).find((entry) => entryKey(entry) === key);
        return item ? item.description || "" : null;
      };
      // Replace the description only while it still equals `from`.
      const replace = (from, to) =>
        onChange((current = []) =>
          current.map((item) => (entryKey(item) === key && (item.description || "") === from ? { ...item, description: to } : item)),
        );

      const now = currentText();
      if (now === null) {
        toast("That role was removed, so the AI rewrite was discarded.");
      } else if (now === sent) {
        replace(sent, improved);
        actionToast(
          "Description enhanced",
          "Undo",
          () => {
            if (currentText() === improved) replace(improved, sent);
            else toast.error("Can't undo: the description was edited since.");
          },
          { variant: "success", duration: 8000 },
        );
      } else {
        actionToast(
          "You edited this description while the AI was working, so your text was kept.",
          "Use AI version",
          () => {
            const latest = currentText();
            if (latest !== null) replace(latest, improved);
          },
          { duration: 10000 },
        );
      }
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setGeneratingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title={fresher ? "Internships & Experience" : "Professional Experience"}
        description={
          fresher
            ? "Internships, part-time work, freelancing or volunteering. No experience yet? Skip this step."
            : "Most recent first. Focus on outcomes, not duties."
        }
        action={<AddButton onClick={addExperience}>{fresher ? "Add internship" : "Add role"}</AddButton>}
      />

      {data.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title={fresher ? "No internships added yet" : "No experience added yet"}
          hint={fresher ? "That's fine for a fresher — your education and projects come first." : "Click “Add role” to begin."}
        />
      ) : (
        <div className="space-y-4">
          {data.map((experience, index) => (
            <ExperienceItem
              key={entryKey(experience, index)}
              experience={experience}
              index={index}
              count={data.length}
              generating={generatingKey !== null && generatingKey === entryKey(experience)}
              busy={generatingKey !== null}
              onField={(field, value) => updateExperience(index, field, value)}
              onRemove={() => removeWithUndo({ list: data, index, onChange, name: `Role ${index + 1}` })}
              onMove={(from, to) => onChange(moveItem(data, from, to))}
              onEnhance={() => generateDescription(experience)}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default ExperienceForm;
