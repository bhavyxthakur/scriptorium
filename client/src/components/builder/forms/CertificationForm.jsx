/**
 * Builder section: certifications (resume field `certification`).
 * Controlled list editor — receives the array as `data` and reports every
 * change as a new array via `onChange`. Rendered by ResumeBuilder.
 */
import { ShieldCheck } from "lucide-react";
import { AddButton, EmptyState, Field, ItemCard, SectionHeader } from "../FormParts";

// issue_date is stored as a Date on the server; the month input needs "YYYY-MM".
const toMonth = (value) => (value ? String(value).slice(0, 7) : "");

const CertificationForm = ({ data = [], onChange }) => {
  const addCertification = () =>
    onChange([...data, { certificate_name: "", description: "", issuer: "", issue_date: "", credential_url: "" }]);

  const removeCertification = (index) => onChange(data.filter((_, i) => i !== index));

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
            <ItemCard key={index} index={index} label="Certificate" onRemove={() => removeCertification(index)}>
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
                <Field label="Issued">
                  <input
                    type="month"
                    className="field"
                    value={toMonth(certification.issue_date)}
                    onChange={(e) => updateCertification(index, "issue_date", e.target.value)}
                  />
                </Field>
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
