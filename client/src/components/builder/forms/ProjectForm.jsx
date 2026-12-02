/**
 * Builder section: projects (resume field `project`).
 * Controlled list editor — receives the array as `data` and reports every
 * change via `onChange` (a new array, or an updater for Undo). Rendered by ResumeBuilder.
 */
import { FolderGit2 } from "lucide-react";
import { useId } from "react";
import { AddButton, EmptyState, Field, ItemCard, SectionHeader } from "../FormParts";
import { entryKey, moveItem, newUid, removeWithUndo } from "../listHelpers";

const ProjectForm = ({ data = [], onChange }) => {
  const hintId = useId();
  const addProject = () => onChange([...data, { uid: newUid(), name: "", type: "", description: "", link: "" }]);

  // Immutable update of one field of one entry.
  const updateProject = (index, field, value) => {
    const updated = [...data];
    updated[index] = { ...updated[index], [field]: value };
    onChange(updated);
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Projects"
        description="Work that proves what you can build."
        action={<AddButton onClick={addProject}>Add project</AddButton>}
      />

      {data.length === 0 ? (
        <EmptyState icon={FolderGit2} title="No projects added yet" hint="Click “Add project” to begin." />
      ) : (
        <div className="space-y-4">
          {data.map((project, index) => (
            <ItemCard
              key={entryKey(project, index)}
              index={index}
              count={data.length}
              label="Project"
              onRemove={() => removeWithUndo({ list: data, index, onChange, name: `Project ${index + 1}` })}
              onMove={(from, to) => onChange(moveItem(data, from, to))}
            >
              <div className="grid gap-3 md:grid-cols-2">
                <Field label="Name">
                  <input
                    className="field"
                    value={project.name || ""}
                    onChange={(e) => updateProject(index, "name", e.target.value)}
                    placeholder="Project name"
                  />
                </Field>
                <Field label="Type">
                  <input
                    className="field"
                    value={project.type || ""}
                    onChange={(e) => updateProject(index, "type", e.target.value)}
                    placeholder="e.g. University, Open source"
                  />
                </Field>
                <Field label="Link" className="md:col-span-2">
                  <input
                    className="field"
                    value={project.link || ""}
                    onChange={(e) => updateProject(index, "link", e.target.value)}
                    placeholder="https://…"
                  />
                </Field>
              </div>
              <Field label="Description">
                <textarea
                  rows={4}
                  className="field"
                  value={project.description || ""}
                  onChange={(e) => updateProject(index, "description", e.target.value)}
                  placeholder={"What it does, your role, and the result — one point per line, e.g.\nBuilt a job queue in Go handling 5k jobs/s\nWrote the dashboard in React"}
                  aria-describedby={`${hintId}-${index}`}
                />
              </Field>
              <p id={`${hintId}-${index}`} className="-mt-2 text-xs text-bone-700">
                One point per line — each line becomes a bullet.
              </p>
            </ItemCard>
          ))}
        </div>
      )}
    </div>
  );
};

export default ProjectForm;
