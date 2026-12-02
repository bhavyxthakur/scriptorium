/**
 * Resume template: "Creative Visual" (registry id "creativeVisual" in configs/design.js).
 * Accent details for creative roles: a timeline for experience, project
 * cards, skill chips and fading accent rules beside the section titles.
 *
 * Props: `data` (the resume object) and `accentColor`. The typeface is
 * applied by the wrapper (ResumePreview / ScaledResume), not here.
 */
import { Fragment } from "react";
import { Award } from "lucide-react";
import { formatMonth, isFresher } from "../configs/resume";
import { Bullets, CertLine, ContactLine, EntryHead, ProjectTitle } from "./blocks";
import { dateRange, degreeText, entries, inkAccent, sectionOrder, textItems } from "./parts";

const ORDER = ["summary", "experience", "project", "education", "skills", "certification", "achievements"];

const Section = ({ title, ink, accentColor, children }) => (
  <section className="mt-[14px]">
    <h2 className="mb-[8px] flex items-center gap-3 text-[13px] font-bold uppercase tracking-[0.08em]" style={{ color: ink }}>
      {title}
      <span className="h-px flex-1" style={{ background: `linear-gradient(to right, ${accentColor}99, transparent)` }} />
    </h2>
    {children}
  </section>
);

const CreativeVisualTemplate = ({ data, accentColor }) => {
  const p = data.personal_info || {};
  const ink = inkAccent(accentColor);
  const fresher = isFresher(data);
  const experience = entries(data.experience);
  const projects = entries(data.project);
  const education = entries(data.education);
  const certifications = entries(data.certification);
  const skills = textItems(data.skills);
  const achievements = textItems(data.achievements);
  const head = { ink, accentColor };

  const sections = {
    summary: data.professional_summary?.trim() && (
      <Section title={fresher ? "Objective" : "Summary"} {...head}>
        <p className="text-gray-700">{data.professional_summary}</p>
      </Section>
    ),
    experience: experience.length > 0 && (
      <Section title={fresher ? "Internships & Experience" : "Experience Timeline"} {...head}>
        <div>
          {experience.map((exp, i) => {
            const last = i === experience.length - 1;
            return (
              <div key={i} data-keep className="flex items-stretch gap-3">
                {/* Timeline: a dot per role, joined by a line down to the next one. */}
                <div className="flex w-2.5 shrink-0 flex-col items-center pt-[6px]">
                  <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: accentColor }} />
                  {!last && <span className="mt-1 w-px flex-1" style={{ backgroundColor: `${accentColor}55` }} />}
                </div>
                <div className={`min-w-0 flex-1 ${last ? "" : "pb-[12px]"}`}>
                  <EntryHead date={dateRange(exp.start_date, exp.end_date, exp.is_current)}>
                    <p className="text-[14px] font-semibold text-gray-900">{exp.position}</p>
                  </EntryHead>
                  {exp.company && <p className="font-medium text-gray-600">{exp.company}</p>}
                  <Bullets text={exp.description} className="text-gray-700" />
                </div>
              </div>
            );
          })}
        </div>
      </Section>
    ),
    project: projects.length > 0 && (
      <Section title="Featured Projects" {...head}>
        <div className="space-y-2">
          {projects.map((proj, i) => (
            <div key={i} data-keep className="rounded-md border-l-4 bg-gray-50 px-3 py-2" style={{ borderColor: accentColor }}>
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
      <Section title="Skills & Tools" {...head}>
        <div className="flex flex-wrap gap-1.5">
          {skills.map((skill, i) => (
            <span key={i} className="rounded-md border px-2 py-[1px] text-gray-700" style={{ borderColor: `${accentColor}66` }}>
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
            <div key={i} className="flex gap-2">
              <Award className="mt-[2px] size-4 shrink-0" style={{ color: ink }} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <CertLine cert={cert} color={ink} descriptionClassName="italic text-gray-600" />
              </div>
            </div>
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
        <h1 className="text-[30px] font-bold leading-tight" style={{ color: ink }}>
          {p.full_name || "Your Name"}
        </h1>
        {p.profession && <p className="mt-0.5 text-[14px] text-gray-600">{p.profession}</p>}
        <ContactLine data={data} center className="mt-2 text-[12px] text-gray-600" separatorClassName="text-gray-300" />
        <div className="mx-auto mt-3 h-[3px] w-16 rounded-full" style={{ backgroundColor: accentColor }} />
      </header>

      {sectionOrder(data, ORDER).map((key) => (
        <Fragment key={key}>{sections[key]}</Fragment>
      ))}
    </div>
  );
};

export default CreativeVisualTemplate;
