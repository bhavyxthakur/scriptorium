/**
 * Resume template: "Sidebar" (registry id "sidebar" in configs/design.js).
 * Two columns: a coloured sidebar (photo, contact, links, skills, education)
 * beside the main column (summary, experience, projects, certifications,
 * achievements). Sidebar text switches to dark on light accent colours.
 *
 * Props: `data` (the resume object) and `accentColor`. The typeface is
 * applied by the wrapper (ResumePreview / ScaledResume), not here.
 */
import { formatMonth, isFresher, summaryTitle } from "../configs/resume";
import { Bullets, CertLine, EntryHead, ExtLink, ProjectTitle } from "./blocks";
import { contactItems, dateRange, degreeText, entries, inkAccent, onAccent, textItems } from "./parts";

const SideHeading = ({ children, color }) => (
  <h2 className="mb-[6px] border-b pb-[3px] text-[12.5px] font-bold uppercase tracking-[0.16em]" style={{ color, borderColor: `${color}4d` }}>
    {children}
  </h2>
);

const MainHeading = ({ children, ink }) => (
  <h2 className="mb-[6px] text-[13px] font-bold uppercase tracking-[0.12em]" style={{ color: ink }}>
    {children}
  </h2>
);

const SidebarTemplate = ({ data, accentColor }) => {
  const p = data.personal_info || {};
  const ink = inkAccent(accentColor);
  const side = onAccent(accentColor);
  const photo = typeof p.image === "string" && p.image ? p.image : "";
  const contact = contactItems(data);
  const experience = entries(data.experience);
  const projects = entries(data.project);
  const education = entries(data.education);
  const certifications = entries(data.certification);
  const skills = textItems(data.skills);
  const achievements = textItems(data.achievements);
  // Freshers lead with education in the main column; others keep it in the sidebar.
  const educationInMain = isFresher(data);

  const educationList = education.length > 0 && (
    <div className="space-y-[10px]">
      {education.map((edu, i) => (
        <div key={i} data-keep>
          <p className="font-semibold">{degreeText(edu)}</p>
          {edu.institution && <p className={educationInMain ? "text-gray-700" : "opacity-85"}>{edu.institution}</p>}
          {(edu.graduation_date || edu.gpa) && (
            <p className={`text-[12px] ${educationInMain ? "text-gray-600" : "opacity-80"}`}>
              {[formatMonth(edu.graduation_date), edu.gpa && `GPA ${edu.gpa}`].filter(Boolean).join(" · ")}
            </p>
          )}
        </div>
      ))}
    </div>
  );

  return (
    <div className="grid min-h-[1056px] grid-cols-[34%_1fr] bg-white text-[13px] leading-[1.45] text-gray-800">
      {/* Sidebar */}
      <aside className="space-y-6 px-6 py-9" style={{ backgroundColor: accentColor, color: side }}>
        {photo && <img src={photo} alt="" className="mx-auto size-28 rounded-full border-4 object-cover" style={{ borderColor: `${side}66` }} />}

        {contact.length > 0 && (
          <section>
            <SideHeading color={side}>Contact</SideHeading>
            <ul className="space-y-[5px] text-[12px]">
              {contact.map(({ key, icon: Icon, text, href }) => (
                <li key={key} className="flex items-start gap-2">
                  <Icon className="mt-[2px] size-3.5 shrink-0 opacity-80" aria-hidden="true" />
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

        {skills.length > 0 && (
          <section>
            <SideHeading color={side}>Skills</SideHeading>
            <ul className="space-y-[3px] text-[12.5px]">
              {skills.map((skill, i) => (
                <li key={i} className="flex items-baseline gap-2">
                  <span className="size-1.5 shrink-0 translate-y-[-2px] rounded-full opacity-70" style={{ backgroundColor: side }} />
                  {skill}
                </li>
              ))}
            </ul>
          </section>
        )}

        {!educationInMain && educationList && (
          <section className="text-[12.5px]">
            <SideHeading color={side}>Education</SideHeading>
            {educationList}
          </section>
        )}
      </aside>

      {/* Main column */}
      <main className="space-y-[16px] px-8 py-9">
        <header>
          <h1 className="text-[28px] font-bold leading-tight text-gray-900">{p.full_name || "Your Name"}</h1>
          {p.profession && <p className="mt-1 text-[15px] font-medium" style={{ color: ink }}>{p.profession}</p>}
        </header>

        {data.professional_summary?.trim() && (
          <section>
            <MainHeading ink={ink}>{summaryTitle(data)}</MainHeading>
            <p className="text-gray-700">{data.professional_summary}</p>
          </section>
        )}

        {educationInMain && educationList && (
          <section>
            <MainHeading ink={ink}>Education</MainHeading>
            {educationList}
          </section>
        )}

        {/* Projects come before internships for freshers. */}
        {educationInMain && projects.length > 0 && <Projects projects={projects} ink={ink} />}

        {experience.length > 0 && (
          <section>
            <MainHeading ink={ink}>{isFresher(data) ? "Internships & Experience" : "Experience"}</MainHeading>
            <div className="space-y-[10px]">
              {experience.map((exp, i) => (
                <div key={i} data-keep>
                  <EntryHead date={dateRange(exp.start_date, exp.end_date, exp.is_current)}>
                    <p className="text-[14px] font-semibold text-gray-900">{exp.position}</p>
                  </EntryHead>
                  {exp.company && <p className="font-medium text-gray-600">{exp.company}</p>}
                  <Bullets text={exp.description} className="text-gray-700" />
                </div>
              ))}
            </div>
          </section>
        )}

        {!educationInMain && projects.length > 0 && <Projects projects={projects} ink={ink} />}

        {certifications.length > 0 && (
          <section>
            <MainHeading ink={ink}>Certifications</MainHeading>
            <div className="space-y-[6px]">
              {certifications.map((cert, i) => (
                <CertLine key={i} cert={cert} color={ink} />
              ))}
            </div>
          </section>
        )}

        {achievements.length > 0 && (
          <section>
            <MainHeading ink={ink}>Achievements</MainHeading>
            <Bullets items={achievements} className="text-gray-700" />
          </section>
        )}
      </main>
    </div>
  );
};

const Projects = ({ projects, ink }) => (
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
);

export default SidebarTemplate;
