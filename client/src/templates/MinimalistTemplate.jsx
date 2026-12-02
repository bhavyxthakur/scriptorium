/**
 * Resume template: "Minimalist" (registry id "minimalist" in configs/design.js).
 * Structured blocks: a centred header and bold section titles on a light
 * accent-tinted band.
 *
 * Props: `data` (the resume object) and `accentColor`. The typeface is
 * applied by the wrapper (ResumePreview / ScaledResume), not here.
 */
import { Fragment } from "react";
import { formatMonth, isFresher, summaryTitle } from "../configs/resume";
import { Bullets, CertLine, ContactLine, EntryHead, ProjectTitle } from "./blocks";
import { dateRange, degreeText, entries, inkAccent, sectionOrder, textItems } from "./parts";

const ORDER = ["summary", "experience", "project", "education", "skills", "certification", "achievements"];

const Section = ({ title, ink, accentColor, children }) => (
  <section className="mt-[14px]">
    <h2
      className="mb-[6px] rounded-sm px-2 py-[3px] text-[13px] font-bold uppercase tracking-[0.08em]"
      style={{ color: ink, backgroundColor: `${accentColor}14` }}
    >
      {title}
    </h2>
    <div className="px-2">{children}</div>
  </section>
);

const MinimalistTemplate = ({ data, accentColor }) => {
  const p = data.personal_info || {};
  const ink = inkAccent(accentColor);
  const experience = entries(data.experience);
  const projects = entries(data.project);
  const education = entries(data.education);
  const certifications = entries(data.certification);
  const skills = textItems(data.skills);
  const achievements = textItems(data.achievements);
  const head = { ink, accentColor };

  const sections = {
    summary: data.professional_summary?.trim() && (
      <Section title={summaryTitle(data)} {...head}>
        <p className="text-gray-700">{data.professional_summary}</p>
      </Section>
    ),
    experience: experience.length > 0 && (
      <Section title={isFresher(data) ? "Internships & Experience" : "Professional Experience"} {...head}>
        <div className="space-y-[10px]">
          {experience.map((exp, i) => (
            <div key={i} data-keep>
              <EntryHead date={dateRange(exp.start_date, exp.end_date, exp.is_current)}>
                <p className="text-[14px] font-semibold text-gray-900">
                  {exp.position}
                  {exp.company && <span className="font-normal text-gray-600">{exp.position ? " | " : ""}{exp.company}</span>}
                </p>
              </EntryHead>
              <Bullets text={exp.description} className="text-gray-700" />
            </div>
          ))}
        </div>
      </Section>
    ),
    project: projects.length > 0 && (
      <Section title="Projects" {...head}>
        <div className="space-y-[10px]">
          {projects.map((proj, i) => (
            <div key={i} data-keep>
              <ProjectTitle proj={proj} color={ink} className="text-[14px] font-semibold text-gray-900" />
              <Bullets text={proj.description} className="text-gray-700" />
            </div>
          ))}
        </div>
      </Section>
    ),
    education: education.length > 0 && (
      <Section title="Education" {...head}>
        <div className="space-y-[10px]">
          {education.map((edu, i) => (
            <div key={i} data-keep>
              <EntryHead date={formatMonth(edu.graduation_date)}>
                <p className="text-[14px] font-semibold text-gray-900">{degreeText(edu)}</p>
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
      <Section title="Core Skills" {...head}>
        <div className="flex flex-wrap gap-1.5">
          {skills.map((skill, i) => (
            <span key={i} className="rounded border border-gray-300 px-2 py-[1px] text-gray-700">
              {skill}
            </span>
          ))}
        </div>
      </Section>
    ),
    certification: certifications.length > 0 && (
      <Section title="Certifications" {...head}>
        <div className="space-y-[6px]">
          {certifications.map((cert, i) => (
            <CertLine key={i} cert={cert} color={ink} />
          ))}
        </div>
      </Section>
    ),
    achievements: achievements.length > 0 && (
      <Section title="Achievements" {...head}>
        <Bullets items={achievements} className="text-gray-700" />
      </Section>
    ),
  };

  return (
    <div className="bg-white px-12 py-10 text-[13px] leading-[1.45] text-gray-800">
      <header className="mb-1 text-center">
        <h1 className="text-[30px] font-light leading-tight tracking-wide" style={{ color: ink }}>
          {p.full_name || "Your Name"}
        </h1>
        {p.profession && <p className="mt-0.5 text-[14px] text-gray-600">{p.profession}</p>}
        <ContactLine data={data} center className="mt-2 text-[12px] text-gray-600" separatorClassName="text-gray-300" />
      </header>

      {sectionOrder(data, ORDER).map((key) => (
        <Fragment key={key}>{sections[key]}</Fragment>
      ))}
    </div>
  );
};

export default MinimalistTemplate;
