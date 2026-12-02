/**
 * Resume template: "Graduate" (registry id "graduate" in configs/design.js).
 * Made for freshers: career objective, education and projects come first,
 * then skills, internships, certifications and achievements. New resumes
 * created with the "Fresher / student" option start on this template.
 *
 * Props: `data` (the resume object) and `accentColor`. The typeface is
 * applied by the wrapper (ResumePreview / ScaledResume), not here.
 */
import { formatMonth, isFresher, summaryTitle } from "../configs/resume";
import { Bullets, CertLine, ContactLine, EntryHead, ProjectTitle } from "./blocks";
import { dateRange, degreeText, entries, inkAccent, textItems } from "./parts";

const Section = ({ title, ink, accentColor, children }) => (
  <section className="mt-[14px]">
    <h2 className="mb-[6px] flex items-center gap-3 text-[13px] font-bold uppercase tracking-[0.1em]" style={{ color: ink }}>
      {title}
      <span className="h-px flex-1" style={{ backgroundColor: accentColor, opacity: 0.35 }} />
    </h2>
    {children}
  </section>
);

const GraduateTemplate = ({ data, accentColor }) => {
  const p = data.personal_info || {};
  const ink = inkAccent(accentColor);
  const head = { ink, accentColor };
  const experience = entries(data.experience);
  const projects = entries(data.project);
  const education = entries(data.education);
  const certifications = entries(data.certification);
  const skills = textItems(data.skills);
  const achievements = textItems(data.achievements);

  return (
    <div className="bg-white px-12 py-10 text-[13px] leading-[1.45] text-gray-800">
      <header className="text-center">
        <h1 className="text-[28px] font-bold leading-tight tracking-tight text-gray-900">{p.full_name || "Your Name"}</h1>
        {p.profession && <p className="mt-0.5 text-[14px] font-medium" style={{ color: ink }}>{p.profession}</p>}
        <ContactLine data={data} center icons iconColor={ink} className="mt-2 text-[12px] text-gray-700" separatorClassName="text-gray-300" />
      </header>

      {data.professional_summary?.trim() && (
        <Section title={summaryTitle(data)} {...head}>
          <p className="text-gray-700">{data.professional_summary}</p>
        </Section>
      )}

      {education.length > 0 && (
        <Section title="Education" {...head}>
          <div className="space-y-[10px]">
            {education.map((edu, i) => (
              <div key={i} data-keep>
                <EntryHead date={formatMonth(edu.graduation_date)}>
                  <p className="text-[14px] font-semibold text-gray-900">{degreeText(edu)}</p>
                </EntryHead>
                {(edu.institution || edu.gpa) && (
                  <p className="text-gray-700">
                    {edu.institution}
                    {edu.gpa && <span className="font-medium text-gray-800">{edu.institution ? " · " : ""}CGPA / Score: {edu.gpa}</span>}
                  </p>
                )}
              </div>
            ))}
          </div>
        </Section>
      )}

      {projects.length > 0 && (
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
      )}

      {skills.length > 0 && (
        <Section title="Skills" {...head}>
          <div className="flex flex-wrap gap-1.5">
            {skills.map((skill, i) => (
              <span key={i} className="rounded border px-2 py-[1px] text-[12px] text-gray-800" style={{ borderColor: `${accentColor}66` }}>
                {skill}
              </span>
            ))}
          </div>
        </Section>
      )}

      {experience.length > 0 && (
        <Section title={isFresher(data) ? "Internships & Experience" : "Experience"} {...head}>
          <div className="space-y-[10px]">
            {experience.map((exp, i) => (
              <div key={i} data-keep>
                <EntryHead date={dateRange(exp.start_date, exp.end_date, exp.is_current)}>
                  <p className="text-[14px] font-semibold text-gray-900">
                    {exp.position}
                    {exp.company && <span className="font-normal text-gray-600">{exp.position ? " — " : ""}{exp.company}</span>}
                  </p>
                </EntryHead>
                <Bullets text={exp.description} className="text-gray-700" />
              </div>
            ))}
          </div>
        </Section>
      )}

      {certifications.length > 0 && (
        <Section title="Certifications" {...head}>
          <div className="space-y-[6px]">
            {certifications.map((cert, i) => (
              <CertLine key={i} cert={cert} color={ink} />
            ))}
          </div>
        </Section>
      )}

      {achievements.length > 0 && (
        <Section title="Achievements & Activities" {...head}>
          <Bullets items={achievements} className="text-gray-700" />
        </Section>
      )}
    </div>
  );
};

export default GraduateTemplate;
