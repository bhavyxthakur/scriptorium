/**
 * Builder section: work experience (resume field `experience`).
 * Controlled list editor — receives the array as `data` and reports every
 * change via `onChange`, either as a new array or (for async AI results) as an
 * updater function of the current array. Each role's description can be
 * rewritten by the AI. Rendered by ResumeBuilder.
 */
import { Briefcase } from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import api, { errorMessage } from "../../../configs/api";
import { AddButton, AiButton, EmptyState, Field, ItemCard, SectionHeader } from "../FormParts";

const ExperienceForm = ({ data = [], onChange, fresher }) => {
  const [generatingIndex, setGeneratingIndex] = useState(-1); // role whose description is being enhanced, -1 = none

  const addExperience = () =>
    onChange([
      ...data,
      { company: "", position: "", start_date: "", end_date: "", description: "", is_current: false },
    ]);

  const removeExperience = (index) => onChange(data.filter((_, i) => i !== index));

  // Immutable update of one field of one entry.
  const updateExperience = (index, field, value) => {
    const updated = [...data];
    updated[index] = { ...updated[index], [field]: value };
    onChange(updated);
  };

  // Ask the AI to polish one role's description, giving it the job title and
  // company as context. The result replaces the text in the form (unsaved).
  // It is applied with an updater against the *latest* list, touching only
  // this entry's description, so edits made while the request ran survive.
  const generateDescription = async (index) => {
    setGeneratingIndex(index);
    const experience = data[index];
    const prompt = `enhance this job description ${experience.description} for the position of ${experience.position} at ${experience.company}.`;

    try {
      const { data: res } = await api.post("/api/ai/enhance-job-desc", { userContent: prompt });
      // Saved roles are matched by id: switching steps resets the remove-lock
      // below, so roles may have been deleted or reordered meanwhile.
      const isTarget = (item, i) => (experience._id ? item._id === experience._id : i === index);
      onChange((current = []) =>
        current.map((item, i) => (isTarget(item, i) ? { ...item, description: res.enhancedContent } : item)),
      );
      toast.success("Description enhanced");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setGeneratingIndex(-1);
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
            <ItemCard
              key={index}
              index={index}
              label="Role"
              onRemove={() => removeExperience(index)}
              // While a role is being enhanced, neither it nor any role above it
              // can be removed: either would shift the index the AI result is
              // written back to. Roles below it don't affect that index.
              removeDisabled={generatingIndex !== -1 && index <= generatingIndex}
            >
              <div className="grid gap-3 md:grid-cols-2">
                <Field label="Company">
                  <input
                    className="field"
                    value={experience.company || ""}
                    onChange={(e) => updateExperience(index, "company", e.target.value)}
                    placeholder="Company name"
                  />
                </Field>
                <Field label="Job title">
                  <input
                    className="field"
                    value={experience.position || ""}
                    onChange={(e) => updateExperience(index, "position", e.target.value)}
                    placeholder="Job title"
                  />
                </Field>
                <Field label="Start">
                  <input
                    type="month"
                    className="field"
                    value={experience.start_date || ""}
                    onChange={(e) => updateExperience(index, "start_date", e.target.value)}
                  />
                </Field>
                <Field label="End">
                  <input
                    type="month"
                    className="field"
                    value={experience.end_date || ""}
                    disabled={experience.is_current}
                    onChange={(e) => updateExperience(index, "end_date", e.target.value)}
                  />
                </Field>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-bone-300">
                <input
                  type="checkbox"
                  className="checkbox"
                  checked={experience.is_current || false}
                  onChange={(e) => updateExperience(index, "is_current", e.target.checked)}
                />
                I currently work here
              </label>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="label mb-0">Description</span>
                  <AiButton
                    onClick={() => generateDescription(index)}
                    loading={generatingIndex === index}
                    // One enhancement at a time keeps the remove-lock above accurate.
                    disabled={!experience.position || !experience.company || generatingIndex !== -1}
                    title={!experience.position || !experience.company ? "Add a company and job title first" : undefined}
                  />
                </div>
                <textarea
                  rows={5}
                  className="field"
                  value={experience.description || ""}
                  onChange={(e) => updateExperience(index, "description", e.target.value)}
                  placeholder="Key responsibilities and measurable achievements…"
                />
              </div>
            </ItemCard>
          ))}
        </div>
      )}
    </div>
  );
};

export default ExperienceForm;
