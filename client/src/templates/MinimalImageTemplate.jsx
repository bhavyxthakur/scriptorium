/**
 * Resume template: "Portrait" (registry id "minimal-image" in configs/design.js).
 * Sidebar layout with a round profile photograph (when one is set): contact,
 * skills and education in a narrow left column, the rest on the right.
 *
 * Unsaved photo uploads arrive as object URLs made by ResumePreview, so the
 * template only ever renders string image sources.
 *
 * Props: `data` (the resume object) and `accentColor`. The typeface is
 * applied by the wrapper (ResumePreview / ScaledResume), not here.
 */
import { Fragment } from "react";
import { formatMonth, isFresher } from "../configs/resume";
import { Bullets, CertLine, EntryHead, ExtLink, ProjectTitle } from "./blocks";
import { contactItems, dateRange, degreeText, entries, inkAccent, sectionOrder, textItems } from "./parts";

const SideHeading = ({ children }) => (
  <h2 className="mb-[6px] border-b border-gray-300 pb-[3px] text-[13px] font-bold uppercase tracking-[0.08em] text-gray-700">{children}</h2>
);

const MainHeading = ({ children, ink }) => (
  <h2 className="mb-[6px] text-[13px] font-bold uppercase tracking-[0.08em]" style={{ color: ink }}>
    {children}
  </h2>
);

const MinimalImageTemplate = ({ data, accentColor }) => {
  const p = data.personal_info || {};
  const ink = inkAccent(accentColor);
  const fresher = isFresher(data);
  const photo = typeof p.image === "string" && p.image ? p.image : "";
  const contact = contactItems(data);
  const experience = entries(data.experience);
  const projects = entries(data.project);
  const education = entries(data.education);
  const certifications = entries(data.certification);
  const skills = textItems(data.skills);
  const achievements = textItems(data.achievements);

  const educationList = (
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
  );

  const main = {
    summary: data.professional_summary?.trim() && (
      <section>
        <MainHeading ink={ink}>{fresher ? "Objective" : "Summary"}</MainHeading>
        <p className="text-gray-700">{data.professional_summary}</p>
      </section>
    ),
    // Freshers lead with education, so it moves to the main column.
    education: fresher && education.length > 0 && (
      <section>
        <MainHeading ink={ink}>Education</MainHeading>
        {educationList}
      </section>
    ),
    experience: experience.length > 0 && (
      <section>
        <MainHeading ink={ink}>{fresher ? "Internships & Experience" : "Experience"}</MainHeading>
        <div className="space-y-[10px]">
          {experience.map((exp, i) => (
            <div key={i} data-keep>
              <EntryHead date={dateRange(exp.start_date, exp.end_date, exp.is_current)}>
                <p className="text-[14px] font-semibold text-gray-900">{exp.position}</p>
              </EntryHead>
              {exp.company && <p className="font-medium" style={{ color: ink }}>{exp.company}</p>}
              <Bullets text={exp.description} className="text-gray-700" />
            </div>
          ))}
        </div>
      </section>
    ),
    project: projects.length > 0 && (
      <section>
        <MainHeading ink={ink}>Projects</MainHeading>
        <div className="space-y-[10px]">
          {projects.map((proj, i) => (
            <div key={i} data-keep>
              <ProjectTitle proj={proj} color={ink} className="text-[14px] font-semibold text-gray-900" />
              <Bullets text={proj.description} className="text-gray-700" />
            </div>
          ))}
        </div>
      </section>
    ),
    certification: certifications.length > 0 && (
      <section>
        <MainHeading ink={ink}>Certifications</MainHeading>
        <div className="space-y-[6px]">
          {certifications.map((cert, i) => (
            <CertLine key={i} cert={cert} color={ink} />
          ))}
        </div>
      </section>
    ),
    achievements: achievements.length > 0 && (
      <section>
        <MainHeading ink={ink}>Achievements</MainHeading>
        <Bullets items={achievements} className="text-gray-700" />
      </section>
    ),
  };

  return (
    <div className="grid grid-cols-[250px_1fr] bg-white text-[13px] leading-[1.45] text-gray-800">
      {/* Header: photo over the sidebar, name over the main column; the name spans both without a photo. */}
      {photo && (
        <div className="flex items-center justify-center pb-6 pt-10">
          <img src={photo} alt="" className="size-32 rounded-full object-cover" style={{ backgroundColor: `${accentColor}33` }} />
        </div>
      )}
      <header className={`flex flex-col justify-center pb-6 pt-10 ${photo ? "pl-8 pr-10" : "col-span-2 px-10"}`}>
        <h1 className="text-[30px] font-bold leading-tight tracking-[0.06em] text-gray-800">{p.full_name || "Your Name"}</h1>
        {p.profession && <p className="mt-1 text-[14px] font-medium uppercase tracking-[0.14em] text-gray-600">{p.profession}</p>}
      </header>

      <aside className="space-y-[14px] border-r border-gray-300 pb-10 pl-10 pr-6">
        {contact.length > 0 && (
          <section>
            <SideHeading>Contact</SideHeading>
            <ul className="space-y-[5px] text-[12px] text-gray-700">
              {contact.map(({ key, icon: Icon, text, href }) => (
                <li key={key} className="flex items-start gap-2">
                  <Icon className="mt-[2px] size-3.5 shrink-0" style={{ color: ink }} aria-hidden="true" />
                  {href ? (
                    <ExtLink href={href} className="min-w-0 [overflow-wrap:anywhere]">
                      {text}
                    </ExtLink>
                  ) : (
                    <span className="min-w-0 [overflow-wrap:anywhere]">{text}</span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {!fresher && education.length > 0 && (
          <section>
            <SideHeading>Education</SideHeading>
            {educationList}
          </section>
        )}

        {skills.length > 0 && (
          <section>
            <SideHeading>Skills</SideHeading>
            <ul className="space-y-[3px] text-gray-700">
              {skills.map((skill, i) => (
                <li key={i} className="flex items-baseline gap-2">
                  <span className="size-[5px] shrink-0 translate-y-[-2px] rounded-full" style={{ backgroundColor: accentColor }} />
                  {skill}
                </li>
              ))}
            </ul>
          </section>
        )}
      </aside>

      <main className="space-y-[14px] pb-10 pl-8 pr-10">
        {sectionOrder(data, ["summary", "experience", "project", "education", "certification", "achievements"]).map((key) => (
          <Fragment key={key}>{main[key]}</Fragment>
        ))}
      </main>
    </div>
  );
};

export default MinimalImageTemplate;
