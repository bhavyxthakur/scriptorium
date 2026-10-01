/**
 * Full-size, printable rendering of a resume in its chosen template, colour
 * and font. Used by ResumeBuilder (live preview) and PublicResume.
 */
import { useEffect, useMemo } from "react";
import { getFontStack, getTemplate } from "../../configs/design";

// The printable resume. Only one per page — print CSS targets #resume-preview.
const ResumePreview = ({ data, template, accentColor, fontFamily, classes = "" }) => {
  const Template = getTemplate(template).component;
  const image = data.personal_info?.image;

  // A freshly picked photo is a File until saved — give templates a URL for it.
  const localImageUrl = useMemo(
    () => (image && typeof image === "object" ? URL.createObjectURL(image) : null),
    [image],
  );
  useEffect(() => () => localImageUrl && URL.revokeObjectURL(localImageUrl), [localImageUrl]);

  const renderData = localImageUrl
    ? { ...data, personal_info: { ...data.personal_info, image: localImageUrl } }
    : data;

  return (
    <div
      id="resume-preview"
      className={`resume-doc paper print:shadow-none ${classes}`}
      style={{ fontFamily: getFontStack(fontFamily) }}
    >
      <Template data={renderData} accentColor={accentColor} />
    </div>
  );
};

export default ResumePreview;
