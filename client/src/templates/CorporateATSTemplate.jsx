/**
 * Resume template: "Corporate ATS" (registry id "corporateATSTemplate" in configs/design.js).
 * A plain single column that applicant-tracking systems read reliably:
 * no photo, no columns, no icons, standard section names, skills as a
 * comma-separated line and every date as text.
 *
 * Props: `data` (the resume object) and `accentColor`. The typeface is
 * applied by the wrapper (ResumePreview / ScaledResume), not here.
 */
import { Fragment } from "react";
import { formatMonth, isFresher, summaryTitle } from "../configs/resume";
import { Bullets, ContactLine, DateText, EntryHead, ExtLink } from "./blocks";
import { dateRange, degreeText, entries, inkAccent, sectionOrder, textItems } from "./parts";
import { toHref } from "../configs/links";

const ORDER = ["summary", "experience", "project", "education", "skills", "certification", "achievements"];

const Section = ({ title, ink, children }) => (
  <section className="mt-[14px]">
    <h2 className="mb-[6px] border-b border-gray-300 pb-[3px] text-[14px] font-bold uppercase tracking-[0.06em]" style={{ color: ink }}>
      {title}
    </h2>
    {children}
  </section>
);

const CorporateATSTemplate = ({ data, accentColor }) => {
  const p = data.personal_info || {};
  const ink = inkAccent(accentColor);
  const experience = entries(data.experience);
  const projects = entries(data.project);
  const education = entries(data.education);
  const certifications = entries(data.certification);
  const skills = textItems(data.skills);
  const achievements = textItems(data.achievements);

  const sections = {
    summary: data.professional_summary?.trim() && (
      <Section title={summaryTitle(data)} ink={ink}>
        <p className="text-gray-800">{data.professional_summary}</p>
      </Section>
    ),
    experience: experience.length > 0 && (
      <Section title={isFresher(data) ? "Internships & Experience" : "Professional Experience"} ink={ink}>
        <div className="space-y-[10px]">
          {experience.map((exp, i) => (
            <div key={i} data-keep>
              <EntryHead date={dateRange(exp.start_date, exp.end_date, exp.is_current)} dateClassName="text-[12px] text-gray-700">
                <p className="text-[14px] font-bold text-gray-900">{exp.position}</p>
              </EntryHead>
              {exp.company && <p className="font-semibold text-gray-700">{exp.company}</p>}
              <Bullets text={exp.description} className="text-gray-800" />
            </div>
          ))}
        </div>
      </Section>
    ),
    project: projects.length > 0 && (
      <Section title="Projects" ink={ink}>
        <div className="space-y-[10px]">
          {projects.map((proj, i) => {
            const href = toHref(proj.link);
            return (
              <div key={i} data-keep>
                <p className="text-[14px] font-bold text-gray-900">
                  {href ? <ExtLink href={href}>{proj.name || "Project"}</ExtLink> : proj.name}
                  {proj.type && <span className="font-normal text-gray-700">{proj.name ? " | " : ""}{proj.type}</span>}
                </p>
                <Bullets text={proj.description} className="text-gray-800" />
              </div>
            );
          })}
        </div>
      </Section>
    ),
    education: education.length > 0 && (
      <Section title="Education" ink={ink}>
        <div className="space-y-[10px]">
          {education.map((edu, i) => (
            <div key={i} data-keep>
              <EntryHead date={formatMonth(edu.graduation_date)} dateClassName="text-[12px] text-gray-700">
                <p className="text-[14px] font-bold text-gray-900">{degreeText(edu)}</p>
              </EntryHead>
              {(edu.institution || edu.gpa) && (
                <p className="text-gray-700">{[edu.institution, edu.gpa && `GPA: ${edu.gpa}`].filter(Boolean).join(" | ")}</p>
              )}
            </div>
          ))}
        </div>
      </Section>
    ),
    skills: skills.length > 0 && (
      <Section title="Skills" ink={ink}>
        <p className="text-gray-800">{skills.join(", ")}</p>
      </Section>
    ),
    certification: certifications.length > 0 && (
      <Section title="Certifications" ink={ink}>
        <div className="space-y-[6px]">
          {certifications.map((cert, i) => {
            const href = toHref(cert.credential_url);
            const name = cert.certificate_name || (href ? "Credential" : "");
            return (
              <div key={i} data-keep>
                <div className="flex items-baseline justify-between gap-4">
                  <p className="min-w-0">
                    {name && <span className="font-semibold text-gray-900">{href ? <ExtLink href={href}>{name}</ExtLink> : name}</span>}
                    {cert.issuer && <span className="text-gray-700">{name ? " — " : ""}{cert.issuer}</span>}
                  </p>
                  <DateText className="text-[12px] text-gray-700">{formatMonth(cert.issue_date)}</DateText>
                </div>
                {cert.description && <p className="text-gray-700">{cert.description}</p>}
              </div>
            );
          })}
        </div>
      </Section>
    ),
    achievements: achievements.length > 0 && (
      <Section title="Achievements" ink={ink}>
        <Bullets items={achievements} className="text-gray-800" />
      </Section>
    ),
  };

  return (
    <div className="bg-white px-12 py-10 text-[13px] leading-[1.45] text-gray-800">
      <header>
        <h1 className="text-[28px] font-bold leading-tight text-gray-900">{p.full_name || "Your Name"}</h1>
        {p.profession && <p className="mt-0.5 text-[14px] font-medium text-gray-700">{p.profession}</p>}
        <ContactLine data={data} className="mt-1.5 text-[12px] text-gray-700" />
      </header>

      {sectionOrder(data, ORDER).map((key) => (
        <Fragment key={key}>{sections[key]}</Fragment>
      ))}
    </div>
  );
};

export default CorporateATSTemplate;
