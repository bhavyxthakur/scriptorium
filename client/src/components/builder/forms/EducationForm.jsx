/**
 * Builder section: education (resume field `education`).
 * Controlled list editor — receives the array as `data` and reports every
 * change via `onChange` (a new array, or an updater for Undo). Rendered by ResumeBuilder.
 */
import { GraduationCap } from "lucide-react";
import { AddButton, EmptyState, Field, ItemCard, MonthField, SectionHeader } from "../FormParts";
import { entryKey, moveItem, newUid, removeWithUndo } from "../listHelpers";

const EducationForm = ({ data = [], onChange, fresher }) => {
  const addEducation = () =>
    onChange([...data, { uid: newUid(), institution: "", degree: "", field: "", graduation_date: "", gpa: "" }]);

  // Immutable update of one field of one entry.
  const updateEducation = (index, field, value) => {
    const updated = [...data];
    updated[index] = { ...updated[index], [field]: value };
    onChange(updated);
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Education"
        description={
          fresher
            ? "Your strongest section: degree first, then Class XII / X if you like. Add your CGPA or percentage."
            : "Degrees, diplomas and relevant study."
        }
        action={<AddButton onClick={addEducation}>Add education</AddButton>}
      />

      {data.length === 0 ? (
        <EmptyState icon={GraduationCap} title="No education added yet" hint="Click “Add education” to begin." />
      ) : (
        <div className="space-y-4">
          {data.map((education, index) => (
            <ItemCard
              key={entryKey(education, index)}
              index={index}
              count={data.length}
              label="Education"
              onRemove={() => removeWithUndo({ list: data, index, onChange, name: `Education ${index + 1}` })}
              onMove={(from, to) => onChange(moveItem(data, from, to))}
            >
              <div className="grid gap-3 md:grid-cols-2">
                <Field label="Institution" className="md:col-span-2">
                  <input
                    className="field"
                    value={education.institution || ""}
                    onChange={(e) => updateEducation(index, "institution", e.target.value)}
                    placeholder="University or school"
                  />
                </Field>
                <Field label="Degree">
                  <input
                    className="field"
                    value={education.degree || ""}
                    onChange={(e) => updateEducation(index, "degree", e.target.value)}
                    placeholder="e.g. BSc, MA"
                  />
                </Field>
                <Field label="Field of study">
                  <input
                    className="field"
                    value={education.field || ""}
                    onChange={(e) => updateEducation(index, "field", e.target.value)}
                    placeholder="e.g. Computer Science"
                  />
                </Field>
                <MonthField
                  label="Graduation"
                  value={education.graduation_date}
                  onChange={(v) => updateEducation(index, "graduation_date", v)}
                />
                <Field label={fresher ? "CGPA / percentage" : "GPA (optional)"}>
                  <input
                    className="field"
                    value={education.gpa || ""}
                    onChange={(e) => updateEducation(index, "gpa", e.target.value)}
                    placeholder="e.g. 3.8 / 4.0"
                  />
                </Field>
              </div>
            </ItemCard>
          ))}
        </div>
      )}
    </div>
  );
};

export default EducationForm;
