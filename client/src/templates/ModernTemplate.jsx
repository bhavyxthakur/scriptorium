/**
 * Resume template: "Modern" (registry id "modern" in configs/design.js).
 * Bold colour-band header with a contemporary rhythm: dated entries with a
 * fine left rule, date chips, and skill pills.
 *
 * The page is always laid out at a fixed 816 px width, so this template uses
 * fixed classes rather than viewport breakpoints (sm:, md:).
 *
 * Props: `data` (the resume object) and `accentColor`. The typeface is
 * applied by the wrapper (ResumePreview / ScaledResume), not here.
 */
import { Fragment } from "react";
import { formatMonth, isFresher, summaryTitle } from "../configs/resume";
import { Bullets, CertLine, ContactLine, DateText, ProjectTitle } from "./blocks";
import { dateRange, degreeText, entries, inkAccent, onAccent, sectionOrder, textItems } from "./parts";

const Section = ({ title, accentColor, children }) => (
  <section className="mt-[14px]">
    <h2 className="mb-[6px] text-[13px] font-bold uppercase tracking-[0.08em] text-gray-900">
      {title}
      <span className="mt-[3px] block h-[2px] w-7 rounded-full" style={{ backgroundColor: accentColor }} />
    </h2>
    {children}
  </section>
);

const ModernTemplate = ({ data, accentColor }) => {
  const p = data.personal_info || {};
  const ink = inkAccent(accentColor);
  const onBand = onAccent(accentColor);
  const fresher = isFresher(data);
  const experience = entries(data.experience);
  const projects = entries(data.project);
  const education = entries(data.education);
  const certifications = entries(data.certification);
  const skills = textItems(data.skills);
  const achievements = textItems(data.achievements);

  const educationBlock = education.length > 0 && (
    <Section title="Education" accentColor={accentColor}>
      <div className="space-y-[10px]">
        {education.map((edu, i) => (
          <div key={i} data-keep>
            <p className="text-[14px] font-semibold text-gray-900">{degreeText(edu)}</p>
            {edu.institution && <p style={{ color: ink }}>{edu.institution}</p>}
            {(edu.graduation_date || edu.gpa) && (
              <p className="text-[12px] text-gray-600">
                {[formatMonth(edu.graduation_date), edu.gpa && `GPA: ${edu.gpa}`].filter(Boolean).join(" · ")}
              </p>
            )}
          </div>
        ))}
      </div>
    </Section>
  );

  const skillsBlock = skills.length > 0 && (
    <Section title="Skills" accentColor={accentColor}>
      <div className="flex flex-wrap gap-1.5">
        {skills.map((skill, i) => (
          <span
            key={i}
            className="rounded-full border px-2.5 py-[2px] text-[12px] font-medium"
            style={{ color: ink, borderColor: `${accentColor}55`, backgroundColor: `${accentColor}12` }}
          >
            {skill}
          </span>
        ))}
      </div>
    </Section>
  );

  const sections = {
    summary: data.professional_summary?.trim() && (
      <Section title={summaryTitle(data)} accentColor={accentColor}>
        <p className="text-gray-700">{data.professional_summary}</p>
      </Section>
    ),
    experience: experience.length > 0 && (
      <Section title={fresher ? "Internships & Experience" : "Experience"} accentColor={accentColor}>
        <div className="space-y-[10px]">
          {experience.map((exp, i) => (
            <div key={i} data-keep className="border-l-2 border-gray-200 pl-4">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-gray-900">{exp.position}</p>
                  {exp.company && <p className="font-medium" style={{ color: ink }}>{exp.company}</p>}
                </div>
                <DateText className="rounded bg-gray-100 px-2 py-[2px] text-[12px] text-gray-600">
                  {dateRange(exp.start_date, exp.end_date, exp.is_current)}
                </DateText>
              </div>
              <Bullets text={exp.description} className="text-gray-700" />
            </div>
          ))}
        </div>
      </Section>
    ),
    project: projects.length > 0 && (
      <Section title="Projects" accentColor={accentColor}>
        <div className="space-y-[10px]">
          {projects.map((proj, i) => (
            <div key={i} data-keep className="border-l-2 pl-4" style={{ borderColor: accentColor }}>
              <ProjectTitle proj={proj} color={ink} className="text-[14px] font-semibold text-gray-900" />
              <Bullets text={proj.description} className="text-gray-700" />
            </div>
          ))}
        </div>
      </Section>
    ),
    // Side by side for experienced resumes; freshers get education near the top instead.
    education: fresher ? educationBlock : null,
    details: !fresher && (educationBlock || skillsBlock) && (
      <div className="grid grid-cols-2 gap-8">
        <div>{educationBlock}</div>
        <div>{skillsBlock}</div>
      </div>
    ),
    skills: fresher ? skillsBlock : null,
    certification: certifications.length > 0 && (
      <Section title="Certifications" accentColor={accentColor}>
        <div className="space-y-[6px]">
          {certifications.map((cert, i) => (
            <CertLine key={i} cert={cert} color={ink} />
          ))}
        </div>
      </Section>
    ),
    achievements: achievements.length > 0 && (
      <Section title="Achievements" accentColor={accentColor}>
        <Bullets items={achievements} className="text-gray-700" />
      </Section>
    ),
  };

  const order = fresher
    ? sectionOrder(data, ["summary", "experience", "project", "education", "skills", "certification", "achievements"])
    : ["summary", "experience", "project", "details", "certification", "achievements"];

  return (
    <div className="bg-white text-[13px] leading-[1.45] text-gray-800">
      <header className="px-12 pb-6 pt-8" style={{ backgroundColor: accentColor, color: onBand }}>
        <h1 className="text-[30px] font-semibold leading-tight tracking-tight">{p.full_name || "Your Name"}</h1>
        {p.profession && <p className="mt-1 text-[14px] font-medium uppercase tracking-[0.14em] opacity-90">{p.profession}</p>}
        <ContactLine
          data={data}
          icons
          className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[12px]"
          separator={null}
        />
      </header>

      <div className="px-12 pb-10 pt-2">
        {order.map((key) => (
          <Fragment key={key}>{sections[key]}</Fragment>
        ))}
      </div>
    </div>
  );
};

export default ModernTemplate;
