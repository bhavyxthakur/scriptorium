/**
 * Resume template: "Graduate" (registry id "graduate" in configs/design.js).
 * Made for freshers: career objective, education and projects come first,
 * then skills, internships, certifications and achievements. New resumes
 * created with the "Fresher / student" option start on this template.
 *
 * Props: `data` (the resume object) and `accentColor`. The typeface is
 * applied by the wrapper (ResumePreview / ScaledResume), not here.
 */
import { ExternalLink } from "lucide-react";
import { toHref } from "../configs/links";
import { formatMonth, isFresher, summaryTitle } from "../configs/resume";
import { contactItems, dateRange, degreeText, lines } from "./parts";

const Section = ({ title, accentColor, children }) => (
  <section className="mt-4">
    <h2 className="mb-2 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.18em]" style={{ color: accentColor }}>
      {title}
      <span className="h-px flex-1" style={{ backgroundColor: accentColor, opacity: 0.35 }} />
    </h2>
    {children}
  </section>
);

const GraduateTemplate = ({ data, accentColor }) => {
  const p = data.personal_info || {};

  return (
    <div className="bg-white px-10 py-8 text-[13.5px] leading-relaxed text-gray-800">
      <header className="text-center">
        <h1 className="text-3xl font-bold tracking-tight text-gray-900">{p.full_name || "Your Name"}</h1>
        {p.profession && <p className="mt-0.5 text-sm font-medium" style={{ color: accentColor }}>{p.profession}</p>}
        <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-gray-600">
          {contactItems(data).map(({ key, icon: Icon, text, href }) => {
            const body = (
              <>
                <Icon className="size-3.5" style={{ color: accentColor }} />
                <span className="break-all">{text}</span>
              </>
            );
            return href ? (
              <a key={key} href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1">
                {body}
              </a>
            ) : (
              <span key={key} className="inline-flex items-center gap-1">
                {body}
              </span>
            );
          })}
        </div>
      </header>

      {data.professional_summary && (
        <Section title={summaryTitle(data)} accentColor={accentColor}>
          <p className="text-gray-700">{data.professional_summary}</p>
        </Section>
      )}

      {data.education?.length > 0 && (
        <Section title="Education" accentColor={accentColor}>
          <div className="space-y-2">
            {data.education.map((edu, i) => (
              <div key={i} className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-semibold text-gray-900">{degreeText(edu)}</p>
                  <p className="text-gray-600">{edu.institution}</p>
                </div>
                <div className="shrink-0 text-right text-xs text-gray-500">
                  <p>{formatMonth(edu.graduation_date)}</p>
                  {edu.gpa && <p className="font-medium text-gray-700">CGPA / Score: {edu.gpa}</p>}
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}

      {data.project?.length > 0 && (
        <Section title="Projects" accentColor={accentColor}>
          <div className="space-y-2.5">
            {data.project.map((proj, i) => (
              <div key={i}>
                <p className="flex items-center gap-1.5 font-semibold text-gray-900">
                  {proj.name}
                  {proj.type && <span className="font-normal text-gray-500">· {proj.type}</span>}
                  {toHref(proj.link) && (
                    <a href={toHref(proj.link)} target="_blank" rel="noopener noreferrer" aria-label={`${proj.name} link`}>
                      <ExternalLink className="size-3" style={{ color: accentColor }} />
                    </a>
                  )}
                </p>
                <ul className="mt-0.5 list-disc pl-5 text-gray-700">
                  {lines(proj.description).map((line, j) => (
                    <li key={j}>{line}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Section>
      )}

      {data.skills?.length > 0 && (
        <Section title="Skills" accentColor={accentColor}>
          <div className="flex flex-wrap gap-1.5">
            {data.skills.map((skill, i) => (
              <span key={i} className="rounded border px-2 py-0.5 text-xs text-gray-700" style={{ borderColor: `${accentColor}55` }}>
                {skill}
              </span>
            ))}
          </div>
        </Section>
      )}

      {data.experience?.length > 0 && (
        <Section title={isFresher(data) ? "Internships & Experience" : "Experience"} accentColor={accentColor}>
          <div className="space-y-2.5">
            {data.experience.map((exp, i) => (
              <div key={i}>
                <div className="flex items-start justify-between gap-4">
                  <p className="font-semibold text-gray-900">
                    {exp.position}
                    {exp.company && <span className="font-normal text-gray-600"> — {exp.company}</span>}
                  </p>
                  <p className="shrink-0 text-xs text-gray-500">{dateRange(exp.start_date, exp.end_date, exp.is_current)}</p>
                </div>
                <ul className="mt-0.5 list-disc pl-5 text-gray-700">
                  {lines(exp.description).map((line, j) => (
                    <li key={j}>{line}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Section>
      )}

      {data.certification?.length > 0 && (
        <Section title="Certifications" accentColor={accentColor}>
          <div className="space-y-1">
            {data.certification.map((cert, i) => (
              <div key={i} className="flex items-start justify-between gap-4">
                <p>
                  <span className="font-medium text-gray-900">{cert.certificate_name}</span>
                  {cert.issuer && <span className="text-gray-600"> — {cert.issuer}</span>}
                  {toHref(cert.credential_url) && (
                    <a href={toHref(cert.credential_url)} target="_blank" rel="noopener noreferrer" className="ml-1 inline-block align-middle" aria-label="Credential">
                      <ExternalLink className="size-3" style={{ color: accentColor }} />
                    </a>
                  )}
                </p>
                <p className="shrink-0 text-xs text-gray-500">{formatMonth(cert.issue_date)}</p>
              </div>
            ))}
          </div>
        </Section>
      )}

      {data.achievements?.length > 0 && (
        <Section title="Achievements & Activities" accentColor={accentColor}>
          <ul className="list-disc space-y-0.5 pl-5 text-gray-700">
            {data.achievements.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
};

export default GraduateTemplate;
