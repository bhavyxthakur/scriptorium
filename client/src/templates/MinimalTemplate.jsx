/**
 * Resume template: "Minimal" (registry id "minimal" in configs/design.js).
 * Light, airy headings and generous whitespace; no rules or ornaments.
 *
 * Props: `data` (the resume object) and `accentColor`. The typeface is
 * applied by the wrapper (ResumePreview / ScaledResume), not here.
 */
import { Fragment } from "react";
import { formatMonth, isFresher } from "../configs/resume";
import { Bullets, CertLine, ContactLine, EntryHead, ProjectTitle } from "./blocks";
import { dateRange, degreeText, entries, inkAccent, sectionOrder, textItems } from "./parts";

const ORDER = ["summary", "experience", "project", "education", "skills", "certification", "achievements"];

const Section = ({ title, ink, children }) => (
  <section className="mt-[18px]">
    <h2 className="mb-[6px] text-[13px] font-semibold uppercase tracking-[0.14em]" style={{ color: ink }}>
      {title}
    </h2>
    {children}
  </section>
);

const MinimalTemplate = ({ data, accentColor }) => {
  const p = data.personal_info || {};
  const ink = inkAccent(accentColor);
  const fresher = isFresher(data);
  const experience = entries(data.experience);
  const projects = entries(data.project);
  const education = entries(data.education);
  const certifications = entries(data.certification);
  const skills = textItems(data.skills);
  const achievements = textItems(data.achievements);

  const sections = {
    summary: data.professional_summary?.trim() && (
      <Section title={fresher ? "Objective" : "Summary"} ink={ink}>
        <p className="text-gray-700">{data.professional_summary}</p>
      </Section>
    ),
    experience: experience.length > 0 && (
      <Section title={fresher ? "Internships & Experience" : "Experience"} ink={ink}>
        <div className="space-y-[12px]">
          {experience.map((exp, i) => (
            <div key={i} data-keep>
              <EntryHead date={dateRange(exp.start_date, exp.end_date, exp.is_current)}>
                <p className="text-[14px] font-medium text-gray-900">{exp.position}</p>
              </EntryHead>
              {exp.company && <p className="text-gray-600">{exp.company}</p>}
              <Bullets text={exp.description} className="text-gray-700" />
            </div>
          ))}
        </div>
      </Section>
    ),
    project: projects.length > 0 && (
      <Section title="Projects" ink={ink}>
        <div className="space-y-[12px]">
          {projects.map((proj, i) => (
            <div key={i} data-keep>
              <ProjectTitle proj={proj} color={ink} className="text-[14px] font-medium text-gray-900" />
              <Bullets text={proj.description} className="text-gray-700" />
            </div>
          ))}
        </div>
      </Section>
    ),
    education: education.length > 0 && (
      <Section title="Education" ink={ink}>
        <div className="space-y-[10px]">
          {education.map((edu, i) => (
            <div key={i} data-keep>
              <EntryHead date={formatMonth(edu.graduation_date)}>
                <p className="text-[14px] font-medium text-gray-900">{degreeText(edu)}</p>
              </EntryHead>
              {(edu.institution || edu.gpa) && (
                <p className="text-gray-600">{[edu.institution, edu.gpa && `GPA: ${edu.gpa}`].filter(Boolean).join(" · ")}</p>
              )}
            </div>
          ))}
        </div>
      </Section>
    ),
    skills: skills.length > 0 && (
      <Section title="Skills" ink={ink}>
        <p className="text-gray-700">{skills.join("  ·  ")}</p>
      </Section>
    ),
    certification: certifications.length > 0 && (
      <Section title="Certifications" ink={ink}>
        <div className="space-y-[6px]">
          {certifications.map((cert, i) => (
            <CertLine key={i} cert={cert} color={ink} nameClassName="font-medium text-gray-900" />
          ))}
        </div>
      </Section>
    ),
    achievements: achievements.length > 0 && (
      <Section title="Achievements" ink={ink}>
        <Bullets items={achievements} className="text-gray-700" />
      </Section>
    ),
  };

  return (
    <div className="bg-white px-14 py-12 text-[13px] leading-[1.5] text-gray-800">
      <header>
        <h1 className="text-[32px] font-light leading-tight tracking-wide text-gray-900">{p.full_name || "Your Name"}</h1>
        {p.profession && <p className="mt-1 text-[13px] font-medium uppercase tracking-[0.16em] text-gray-600">{p.profession}</p>}
        <ContactLine data={data} className="mt-3 text-[12px] text-gray-600" separatorClassName="text-gray-300" />
      </header>

      {sectionOrder(data, ORDER).map((key) => (
        <Fragment key={key}>{sections[key]}</Fragment>
      ))}
    </div>
  );
};

export default MinimalTemplate;
