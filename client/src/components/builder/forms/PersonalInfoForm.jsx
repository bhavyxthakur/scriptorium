/**
 * Builder section: personal details and profile photo (resume field
 * `personal_info`). Receives the object as `data` and reports each edit as a
 * new object via `onChange`. Rendered by ResumeBuilder, which also owns the
 * "remove background" flag sent with the photo on save.
 *
 * `image` is either a saved URL (string), "" when there is no photo, or, after
 * picking a new photo, a File that ResumeBuilder uploads on the next save.
 */
import { BriefcaseBusiness, Camera, Github, Globe, Linkedin, Mail, MapPin, Phone, Trash2, User } from "lucide-react";
import { useEffect, useMemo } from "react";
import { SectionHeader } from "../FormParts";

// Text inputs rendered in a two-column grid, in this order.
const FIELDS = [
  { key: "full_name", label: "Full name", icon: User, type: "text", required: true },
  { key: "profession", label: "Profession", icon: BriefcaseBusiness, type: "text" },
  { key: "email", label: "Email address", icon: Mail, type: "email", required: true },
  { key: "phone", label: "Phone number", icon: Phone, type: "tel" },
  { key: "location", label: "Location", icon: MapPin, type: "text" },
  { key: "linkedin", label: "LinkedIn", icon: Linkedin, type: "url" },
  { key: "github", label: "GitHub", icon: Github, type: "url" },
  { key: "website", label: "Website", icon: Globe, type: "url" },
];

const PersonalInfoForm = ({ data, onChange, removeBackground, setRemoveBackground }) => {
  const handleChange = (field, value) => onChange({ ...data, [field]: value });

  // Avatar source: the saved URL, or a temporary blob URL for a newly picked
  // File (revoked when it changes or the form unmounts, to avoid leaks).
  const imageSrc = useMemo(() => {
    if (!data.image) return null;
    return typeof data.image === "string" ? data.image : URL.createObjectURL(data.image);
  }, [data.image]);

  useEffect(() => {
    return () => imageSrc?.startsWith("blob:") && URL.revokeObjectURL(imageSrc);
  }, [imageSrc]);

  return (
    <div className="space-y-6">
      <SectionHeader title="Personal Information" description="How employers will know and reach you." />

      <div className="flex flex-wrap items-center gap-5">
        <label className="group relative cursor-pointer">
          {imageSrc ? (
            <img
              src={imageSrc}
              alt="Profile"
              className="size-20 rounded-full object-cover ring-1 ring-ink-500 group-hover:opacity-80"
            />
          ) : (
            <div className="grid size-20 place-items-center rounded-full border border-dashed border-ink-500 text-bone-500 group-hover:border-silver-500 group-hover:text-silver-300">
              <Camera className="size-6" />
            </div>
          )}
          <input
            type="file"
            accept="image/jpeg, image/png"
            className="hidden"
            onChange={(e) => {
              // Cancelling the picker fires change with no file: keep the current photo.
              const file = e.target.files?.[0];
              if (file) handleChange("image", file);
              // Reset so choosing the same file again still fires change.
              e.target.value = "";
            }}
          />
        </label>
        <div className="text-sm">
          <p className="text-bone-100">Profile photo</p>
          <p className="text-xs text-bone-500">Optional · shown by the Portrait, Corporate ATS, Executive and Sidebar templates</p>
          {/* Clearing the photo is saved like any other edit (image becomes ""). */}
          {data.image && (
            <button
              type="button"
              onClick={() => {
                handleChange("image", "");
                setRemoveBackground(false);
              }}
              className="mt-2 flex items-center gap-1.5 text-xs text-bone-500 transition-colors hover:text-accent-300"
            >
              <Trash2 className="size-3.5" /> Remove photo
            </button>
          )}
          {/* Background removal only applies to a new upload, so it's offered only for an unsaved File. */}
          {typeof data.image === "object" && data.image && (
            <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-xs text-bone-300">
              <input
                type="checkbox"
                className="checkbox"
                checked={removeBackground}
                onChange={() => setRemoveBackground((prev) => !prev)}
              />
              Remove background (AI)
            </label>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {FIELDS.map(({ key, label, icon: Icon, type, required }) => (
          <label key={key} className="block">
            <span className="label">
              <Icon className="size-3.5" /> {label}
              {required && <span className="text-accent-400">*</span>}
            </span>
            <input
              className="field"
              placeholder={label}
              required={required}
              type={type}
              value={data[key] || ""}
              onChange={(e) => handleChange(key, e.target.value)}
            />
          </label>
        ))}
      </div>
      <p className="text-xs text-bone-500">
        LinkedIn, GitHub and Website appear on the resume as clickable names. Paste the full address of each profile above.
      </p>
    </div>
  );
};

export default PersonalInfoForm;
