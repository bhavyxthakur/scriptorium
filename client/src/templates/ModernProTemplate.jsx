/**
 * Resume template: "Executive" (registry id "modernProTemplate" in configs/design.js).
 * Senior, two-column layout: experience and projects in the wide column,
 * education, skills, certifications and achievements in the narrow one.
 * Shows the profile photo when one is set.
 *
 * Props: `data` (the resume object) and `accentColor`. The typeface is
 * applied by the wrapper (ResumePreview / ScaledResume), not here.
 */
import { Fragment } from "react";
import { formatMonth, isFresher } from "../configs/resume";
import { Bullets, CertLine, ContactLine, EntryHead, ProjectTitle } from "./blocks";
import { dateRange, degreeText, entries, inkAccent, sectionOrder, textItems } from "./parts";

const Section = ({ title, accentColor, children }) => (
  <section className="mt-[14px] first:mt-0">
    <h2 className="mb-[6px] border-b-2 pb-[3px] text-[13px] font-bold uppercase tracking-[0.08em] text-gray-900" style={{ borderColor: accentColor }}>
      {title}
    </h2>
    {children}
  </section>
);

const ModernProTemplate = ({ data, accentColor }) => {
  const p = data.personal_info || {};
  const ink = inkAccent(accentColor);
  const fresher = isFresher(data);
  const photo = typeof p.image === "string" && p.image ? p.image : "";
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
            <p className="font-semibold text-gray-900">{degreeText(edu)}</p>
            {edu.institution && <p className="text-gray-700">{edu.institution}</p>}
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

  const main = {
    summary: data.professional_summary?.trim() && (
      <Section title={fresher ? "Objective" : "Profile"} accentColor={accentColor}>
        <p className="text-gray-700">{data.professional_summary}</p>
      </Section>
    ),
    // Freshers lead with education, so it moves to the main column.
    education: fresher && educationBlock,
    experience: experience.length > 0 && (
      <Section title={fresher ? "Internships & Experience" : "Experience"} accentColor={accentColor}>
        <div className="space-y-[10px]">
          {experience.map((exp, i) => (
            <div key={i} data-keep>
              <EntryHead date={dateRange(exp.start_date, exp.end_date, exp.is_current)} dateClassName="text-[12px] font-medium text-gray-600">
                <p className="text-[14px]">
                  <span className="font-semibold text-gray-900">{exp.company || exp.position}</span>
                  {exp.company && exp.position && <span className="text-gray-700"> — {exp.position}</span>}
                </p>
              </EntryHead>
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
            <div key={i} data-keep>
              <ProjectTitle proj={proj} color={ink} className="text-[14px] font-semibold text-gray-900" typeClassName="font-normal text-gray-600" />
              <Bullets text={proj.description} className="text-gray-700" />
            </div>
          ))}
        </div>
      </Section>
    ),
  };

  return (
    <div className="bg-white text-[13px] leading-[1.45] text-gray-800">
      <header className="flex items-center gap-7 border-b border-gray-300 px-10 pb-6 pt-9">
        {photo && <img src={photo} alt="" className="size-24 shrink-0 rounded-md object-cover" />}
        <div className="min-w-0">
          <h1 className="text-[30px] font-bold leading-tight text-gray-900">{p.full_name || "Your Name"}</h1>
          {p.profession && <p className="mt-0.5 text-[16px] font-medium text-gray-600">{p.profession}</p>}
          <ContactLine data={data} icons iconColor={ink} className="mt-2 text-[12px] text-gray-700" separatorClassName="text-gray-300" />
        </div>
      </header>

      <div className="grid grid-cols-[1fr_250px] divide-x divide-gray-200">
        <main className="px-10 py-6">
          {sectionOrder(data, ["summary", "experience", "project", "education"]).map((key) => (
            <Fragment key={key}>{main[key]}</Fragment>
          ))}
        </main>

        <aside className="py-6 pl-6 pr-10">
          {!fresher && educationBlock}

          {skills.length > 0 && (
            <Section title="Skills" accentColor={accentColor}>
              <ul className="space-y-[3px] text-gray-700">
                {skills.map((skill, i) => (
                  <li key={i} className="flex items-baseline gap-2">
                    <span className="size-[5px] shrink-0 translate-y-[-2px] rounded-full" style={{ backgroundColor: accentColor }} />
                    {skill}
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {certifications.length > 0 && (
            <Section title="Certifications" accentColor={accentColor}>
              <div className="space-y-[8px]">
                {certifications.map((cert, i) => (
                  <CertLine key={i} cert={cert} color={ink} stacked dateClassName="text-[12px]" descriptionClassName="text-[12px] text-gray-600" />
                ))}
              </div>
            </Section>
          )}

          {achievements.length > 0 && (
            <Section title="Achievements" accentColor={accentColor}>
              <Bullets items={achievements} className="text-gray-700" />
            </Section>
          )}
        </aside>
      </div>
    </div>
  );
};

export default ModernProTemplate;
