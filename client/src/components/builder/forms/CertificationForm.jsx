/**
 * Builder section: certifications (resume field `certification`).
 * Controlled list editor — receives the array as `data` and reports every
 * change via `onChange` (a new array, or an updater for Undo). Rendered by ResumeBuilder.
 */
import { ShieldCheck } from "lucide-react";
import { AddButton, EmptyState, Field, ItemCard, MonthField, SectionHeader } from "../FormParts";
import { entryKey, moveItem, newUid, removeWithUndo } from "../listHelpers";

// issue_date is stored as a Date on the server ("2024-03-01T00:00:00.000Z");
// the month input needs "YYYY-MM". Only values that start like a date are
// shortened — anything else is passed through untouched, so typing a date in
// a browser without a month picker (where this is a plain text box) still works.
const toMonth = (value) => {
  const text = value ? String(value) : "";
  return /^\d{4}-\d{2}/.test(text) ? text.slice(0, 7) : text;
};

const CertificationForm = ({ data = [], onChange }) => {
  const addCertification = () =>
    onChange([...data, { uid: newUid(), certificate_name: "", description: "", issuer: "", issue_date: "", credential_url: "" }]);

  // Immutable update of one field of one entry.
  const updateCertification = (index, field, value) => {
    const updated = [...data];
    updated[index] = { ...updated[index], [field]: value };
    onChange(updated);
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Certifications"
        description="Credentials, licences and courses worth mentioning."
        action={<AddButton onClick={addCertification}>Add certification</AddButton>}
      />

      {data.length === 0 ? (
        <EmptyState icon={ShieldCheck} title="No certifications added yet" hint="Click “Add certification” to begin." />
      ) : (
        <div className="space-y-4">
          {data.map((certification, index) => (
            <ItemCard
              key={entryKey(certification, index)}
              index={index}
              count={data.length}
              label="Certificate"
              onRemove={() => removeWithUndo({ list: data, index, onChange, name: `Certificate ${index + 1}` })}
              onMove={(from, to) => onChange(moveItem(data, from, to))}
            >
              <div className="grid gap-3 md:grid-cols-2">
                <Field label="Certificate">
                  <input
                    className="field"
                    value={certification.certificate_name || ""}
                    onChange={(e) => updateCertification(index, "certificate_name", e.target.value)}
                    placeholder="e.g. AWS Solutions Architect"
                  />
                </Field>
                <Field label="Issuer">
                  <input
                    className="field"
                    value={certification.issuer || ""}
                    onChange={(e) => updateCertification(index, "issuer", e.target.value)}
                    placeholder="e.g. Amazon Web Services"
                  />
                </Field>
                <Field label="Credential URL">
                  <input
                    className="field"
                    value={certification.credential_url || ""}
                    onChange={(e) => updateCertification(index, "credential_url", e.target.value)}
                    placeholder="https://…"
                  />
                </Field>
                <MonthField
                  label="Issued"
                  value={toMonth(certification.issue_date)}
                  onChange={(v) => updateCertification(index, "issue_date", v)}
                />
              </div>
              <Field label="Description">
                <input
                  className="field"
                  value={certification.description || ""}
                  onChange={(e) => updateCertification(index, "description", e.target.value)}
                  placeholder="What it covers (optional)"
                />
              </Field>
            </ItemCard>
          ))}
        </div>
      )}
    </div>
  );
};

export default CertificationForm;
