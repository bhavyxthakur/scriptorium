/**
 * Resume template: "Compact" (registry id "compact" in configs/design.js).
 * A dense, ATS-friendly single column that fits a lot on one page: left
 * aligned, headings with an accent bar, dates on the right, skills inline,
 * no photo and no icons.
 *
 * Props: `data` (the resume object) and `accentColor`. The typeface is
 * applied by the wrapper (ResumePreview / ScaledResume), not here.
 */
import { Fragment } from "react";
import { toHref } from "../configs/links";
import { formatMonth, isFresher, summaryTitle } from "../configs/resume";
import { Bullets, ContactLine, EntryHead, ExtLink } from "./blocks";
import { dateRange, degreeText, entries, inkAccent, sectionOrder, textItems } from "./parts";

const ORDER = ["summary", "skills", "experience", "project", "education", "certification", "achievements"];

const Section = ({ title, accentColor, children }) => (
  <section className="mt-[12px]">
    <h2 className="mb-[5px] border-l-4 pl-2 text-[13.5px] font-bold uppercase tracking-[0.06em] text-gray-900" style={{ borderColor: accentColor }}>
      {title}
    </h2>
    {children}
  </section>
);

// Title on the left, dates on the right, optional "| meta" and bullets.
const Row = ({ title, meta, dates, text, link }) => (
  <div data-keep>
    <EntryHead date={dates} dateClassName="text-[12px] text-gray-600">
      <p>
        {title && (
          <span className="font-semibold text-gray-900">{link ? <ExtLink href={link}>{title}</ExtLink> : title}</span>
        )}
        {meta && <span className="text-gray-700">{title ? " | " : ""}{meta}</span>}
      </p>
    </EntryHead>
    <Bullets text={text} tight className="text-gray-800" />
  </div>
);

const CompactTemplate = ({ data, accentColor }) => {
  const p = data.personal_info || {};
  const experience = entries(data.experience);
  const projects = entries(data.project);
  const education = entries(data.education);
  const certifications = entries(data.certification);
  const skills = textItems(data.skills);
  const achievements = textItems(data.achievements);

  const sections = {
    summary: data.professional_summary?.trim() && (
      <Section title={summaryTitle(data)} accentColor={accentColor}>
        <p className="text-gray-800">{data.professional_summary}</p>
      </Section>
    ),
    skills: skills.length > 0 && (
      <Section title="Skills" accentColor={accentColor}>
        <p className="text-gray-800">{skills.join(", ")}</p>
      </Section>
    ),
    experience: experience.length > 0 && (
      <Section title={isFresher(data) ? "Internships & Experience" : "Experience"} accentColor={accentColor}>
        <div className="space-y-[7px]">
          {experience.map((exp, i) => (
            <Row key={i} title={exp.position} meta={exp.company} dates={dateRange(exp.start_date, exp.end_date, exp.is_current)} text={exp.description} />
          ))}
        </div>
      </Section>
    ),
    project: projects.length > 0 && (
      <Section title="Projects" accentColor={accentColor}>
        <div className="space-y-[7px]">
          {projects.map((proj, i) => (
            <Row key={i} title={proj.name} meta={proj.type} text={proj.description} link={toHref(proj.link)} />
          ))}
        </div>
      </Section>
    ),
    education: education.length > 0 && (
      <Section title="Education" accentColor={accentColor}>
        <div className="space-y-[5px]">
          {education.map((edu, i) => (
            <Row
              key={i}
              title={degreeText(edu)}
              meta={[edu.institution, edu.gpa && `GPA ${edu.gpa}`].filter(Boolean).join(" | ")}
              dates={formatMonth(edu.graduation_date)}
            />
          ))}
        </div>
      </Section>
    ),
    certification: certifications.length > 0 && (
      <Section title="Certifications" accentColor={accentColor}>
        <div className="space-y-[5px]">
          {certifications.map((cert, i) => (
            <Row key={i} title={cert.certificate_name} meta={cert.issuer} dates={formatMonth(cert.issue_date)} text={cert.description} link={toHref(cert.credential_url)} />
          ))}
        </div>
      </Section>
    ),
    achievements: achievements.length > 0 && (
      <Section title="Achievements" accentColor={accentColor}>
        <Bullets items={achievements} tight className="text-gray-800" />
      </Section>
    ),
  };

  return (
    <div className="bg-white px-10 py-8 text-[13px] leading-[1.4] text-gray-800">
      <header className="border-b-2 pb-2" style={{ borderColor: accentColor }}>
        <h1 className="text-[28px] font-bold leading-tight text-gray-900">{p.full_name || "Your Name"}</h1>
        {p.profession && <p className="text-[14px] font-medium" style={{ color: inkAccent(accentColor) }}>{p.profession}</p>}
        <ContactLine data={data} className="mt-1 text-[12px] text-gray-700" separatorClassName="text-gray-400" />
      </header>

      {/* Freshers lead with education and projects; experienced candidates with experience. */}
      {sectionOrder(data, ORDER).map((key) => (
        <Fragment key={key}>{sections[key]}</Fragment>
      ))}
    </div>
  );
};

export default CompactTemplate;
