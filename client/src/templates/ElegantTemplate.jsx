/**
 * Resume template: "Elegant" (registry id "elegant" in configs/design.js).
 * A centred, refined layout: spaced capitals for headings between fine rules,
 * italic company names and quiet dates. Pairs well with the serif typefaces.
 *
 * Props: `data` (the resume object) and `accentColor`. The typeface is
 * applied by the wrapper (ResumePreview / ScaledResume), not here.
 */
import { Fragment } from "react";
import { toHref } from "../configs/links";
import { formatMonth, isFresher, summaryTitle } from "../configs/resume";
import { Bullets, ContactLine, EntryHead, ExtLink } from "./blocks";
import { dateRange, degreeText, entries, inkAccent, sectionOrder, textItems } from "./parts";

const ORDER = ["summary", "experience", "education", "project", "skills", "certification", "achievements"];

const Section = ({ title, ink, children }) => (
  <section className="mt-[18px]">
    <h2 className="mb-[8px] flex items-center gap-4 text-[12.5px] font-semibold uppercase tracking-[0.24em]">
      <span className="h-px flex-1 bg-gray-300" />
      <span style={{ color: ink }}>{title}</span>
      <span className="h-px flex-1 bg-gray-300" />
    </h2>
    {children}
  </section>
);

// One dated entry: bold title, italic subtitle, dates on the right, then bullet lines.
const Entry = ({ title, subtitle, dates, text, link }) => (
  <div data-keep>
    <EntryHead date={dates} dateClassName="text-[12px] tracking-wide text-gray-500">
      <p className="text-[14px] font-semibold text-gray-900">
        {link ? <ExtLink href={link}>{title}</ExtLink> : title}
        {subtitle && <span className="text-[13px] font-normal italic text-gray-600">{title ? ", " : ""}{subtitle}</span>}
      </p>
    </EntryHead>
    <Bullets text={text} className="text-gray-700" />
  </div>
);

const ElegantTemplate = ({ data, accentColor }) => {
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
        <p className="text-center text-gray-700">{data.professional_summary}</p>
      </Section>
    ),
    experience: experience.length > 0 && (
      <Section title={isFresher(data) ? "Internships & Experience" : "Experience"} ink={ink}>
        <div className="space-y-[12px]">
          {experience.map((exp, i) => (
            <Entry key={i} title={exp.position} subtitle={exp.company} dates={dateRange(exp.start_date, exp.end_date, exp.is_current)} text={exp.description} />
          ))}
        </div>
      </Section>
    ),
    education: education.length > 0 && (
      <Section title="Education" ink={ink}>
        <div className="space-y-[10px]">
          {education.map((edu, i) => (
            <Entry
              key={i}
              title={degreeText(edu)}
              subtitle={[edu.institution, edu.gpa && `GPA ${edu.gpa}`].filter(Boolean).join(" · ")}
              dates={formatMonth(edu.graduation_date)}
            />
          ))}
        </div>
      </Section>
    ),
    project: projects.length > 0 && (
      <Section title="Projects" ink={ink}>
        <div className="space-y-[12px]">
          {projects.map((proj, i) => (
            <Entry key={i} title={proj.name} subtitle={proj.type} text={proj.description} link={toHref(proj.link)} />
          ))}
        </div>
      </Section>
    ),
    skills: skills.length > 0 && (
      <Section title="Skills" ink={ink}>
        <p className="text-center text-gray-700">{skills.join("  ·  ")}</p>
      </Section>
    ),
    certification: certifications.length > 0 && (
      <Section title="Certifications" ink={ink}>
        <div className="space-y-[8px]">
          {certifications.map((cert, i) => (
            <Entry
              key={i}
              title={cert.certificate_name}
              subtitle={cert.issuer}
              dates={formatMonth(cert.issue_date)}
              text={cert.description}
              link={toHref(cert.credential_url)}
            />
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
      <header className="text-center">
        <h1 className="text-[30px] font-normal uppercase leading-tight tracking-[0.12em] text-gray-900">{p.full_name || "Your Name"}</h1>
        {p.profession && <p className="mt-1.5 text-[12.5px] uppercase tracking-[0.3em]" style={{ color: ink }}>{p.profession}</p>}
        <div className="mx-auto mt-4 h-px w-24" style={{ backgroundColor: accentColor }} />
        <ContactLine data={data} center separator="|" className="mt-3 text-[12px] text-gray-600" separatorClassName="text-gray-300" />
      </header>

      {sectionOrder(data, ORDER).map((key) => (
        <Fragment key={key}>{sections[key]}</Fragment>
      ))}
    </div>
  );
};

export default ElegantTemplate;
