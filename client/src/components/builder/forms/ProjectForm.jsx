/**
 * Builder section: projects (resume field `project`).
 * Controlled list editor — receives the array as `data` and reports every
 * change as a new array via `onChange`. Rendered by ResumeBuilder.
 */
import { FolderGit2 } from "lucide-react";
import { AddButton, EmptyState, Field, ItemCard, SectionHeader } from "../FormParts";

const ProjectForm = ({ data = [], onChange }) => {
  const addProject = () => onChange([...data, { name: "", type: "", description: "", link: "" }]);

  const removeProject = (index) => onChange(data.filter((_, i) => i !== index));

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
            <ItemCard key={index} index={index} label="Project" onRemove={() => removeProject(index)}>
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
                  placeholder="What it does, your role, and the result…"
                />
              </Field>
            </ItemCard>
          ))}
        </div>
      )}
    </div>
  );
};

export default ProjectForm;
