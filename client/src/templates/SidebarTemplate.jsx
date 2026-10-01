/**
 * Resume template: "Sidebar" (registry id "sidebar" in configs/design.js).
 * Two columns: a coloured sidebar (photo, contact, links, skills, education)
 * beside the main column (summary, experience, projects, certifications,
 * achievements).
 *
 * Props: `data` (the resume object) and `accentColor`. The typeface is
 * applied by the wrapper (ResumePreview / ScaledResume), not here.
 */
import { ExternalLink } from "lucide-react";
import { toHref } from "../configs/links";
import { formatMonth, isFresher, summaryTitle } from "../configs/resume";
import { contactItems, dateRange, degreeText, lines } from "./parts";

const SideHeading = ({ children }) => (
  <h2 className="mb-2 border-b border-white/30 pb-1 text-[11px] font-bold uppercase tracking-[0.2em] text-white">{children}</h2>
);

const MainHeading = ({ children, accentColor }) => (
  <h2 className="mb-2 text-sm font-bold uppercase tracking-[0.15em]" style={{ color: accentColor }}>
    {children}
  </h2>
);

const SidebarTemplate = ({ data, accentColor }) => {
  const p = data.personal_info || {};
  // Freshers lead with education in the main column; others keep it in the sidebar.
  const educationInMain = isFresher(data);

  const education = data.education?.length > 0 && (
    <div className="space-y-2">
      {data.education.map((edu, i) => (
        <div key={i}>
          <p className="font-semibold">{degreeText(edu)}</p>
          <p className={educationInMain ? "text-gray-600" : "text-white/80"}>{edu.institution}</p>
          <p className={`text-xs ${educationInMain ? "text-gray-500" : "text-white/70"}`}>
            {[formatMonth(edu.graduation_date), edu.gpa && `GPA ${edu.gpa}`].filter(Boolean).join(" · ")}
          </p>
        </div>
      ))}
    </div>
  );

  return (
    <div className="grid min-h-[1056px] grid-cols-[34%_1fr] bg-white text-[13px] leading-relaxed text-gray-800">
      {/* Sidebar */}
      <aside className="space-y-6 px-6 py-8 text-white" style={{ backgroundColor: accentColor }}>
        {typeof p.image === "string" && p.image && (
          <img src={p.image} alt="" className="mx-auto size-28 rounded-full border-4 border-white/40 object-cover" />
        )}

        <section>
          <SideHeading>Contact</SideHeading>
          <ul className="space-y-1.5 text-xs">
            {contactItems(data).map(({ key, icon: Icon, text, href }) => (
              <li key={key} className="flex items-start gap-2">
                <Icon className="mt-0.5 size-3.5 shrink-0 opacity-80" />
                {href ? (
                  <a href={href} target="_blank" rel="noopener noreferrer" className="break-all">
                    {text}
                  </a>
                ) : (
                  <span className="break-all">{text}</span>
                )}
              </li>
            ))}
          </ul>
        </section>

        {data.skills?.length > 0 && (
          <section>
            <SideHeading>Skills</SideHeading>
            <ul className="space-y-1 text-xs">
              {data.skills.map((skill, i) => (
                <li key={i} className="flex items-center gap-2">
                  <span className="size-1.5 rounded-full bg-white/70" /> {skill}
                </li>
              ))}
            </ul>
          </section>
        )}

        {!educationInMain && education && (
          <section className="text-xs">
            <SideHeading>Education</SideHeading>
            {education}
          </section>
        )}
      </aside>

      {/* Main column */}
      <main className="space-y-5 px-8 py-8">
        <header>
          <h1 className="text-3xl font-bold leading-tight text-gray-900">{p.full_name || "Your Name"}</h1>
          {p.profession && <p className="mt-1 text-base font-medium" style={{ color: accentColor }}>{p.profession}</p>}
        </header>

        {data.professional_summary && (
          <section>
            <MainHeading accentColor={accentColor}>{summaryTitle(data)}</MainHeading>
            <p className="text-gray-700">{data.professional_summary}</p>
          </section>
        )}

        {educationInMain && education && (
          <section>
            <MainHeading accentColor={accentColor}>Education</MainHeading>
            {education}
          </section>
        )}

        {data.experience?.length > 0 && (
          <section>
            <MainHeading accentColor={accentColor}>{isFresher(data) ? "Internships & Experience" : "Experience"}</MainHeading>
            <div className="space-y-3">
              {data.experience.map((exp, i) => (
                <div key={i}>
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="font-semibold text-gray-900">{exp.position}</p>
                    <p className="shrink-0 text-xs text-gray-500">{dateRange(exp.start_date, exp.end_date, exp.is_current)}</p>
                  </div>
                  <p className="text-xs font-medium text-gray-600">{exp.company}</p>
                  <ul className="mt-1 list-disc pl-5 text-gray-700">
                    {lines(exp.description).map((line, j) => (
                      <li key={j}>{line}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        )}

        {data.project?.length > 0 && (
          <section>
            <MainHeading accentColor={accentColor}>Projects</MainHeading>
            <div className="space-y-2.5">
              {data.project.map((proj, i) => (
                <div key={i}>
                  <p className="flex items-center gap-1.5 font-semibold text-gray-900">
                    {proj.name}
                    {proj.type && <span className="text-xs font-normal text-gray-500">({proj.type})</span>}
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
          </section>
        )}

        {data.certification?.length > 0 && (
          <section>
            <MainHeading accentColor={accentColor}>Certifications</MainHeading>
            <ul className="space-y-1">
              {data.certification.map((cert, i) => (
                <li key={i} className="flex items-baseline justify-between gap-3">
                  <span>
                    <span className="font-medium text-gray-900">{cert.certificate_name}</span>
                    {cert.issuer && <span className="text-gray-600"> · {cert.issuer}</span>}
                    {toHref(cert.credential_url) && (
                      <a href={toHref(cert.credential_url)} target="_blank" rel="noopener noreferrer" className="ml-1 inline-block align-middle" aria-label="Credential">
                        <ExternalLink className="size-3" style={{ color: accentColor }} />
                      </a>
                    )}
                  </span>
                  <span className="shrink-0 text-xs text-gray-500">{formatMonth(cert.issue_date)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {data.achievements?.length > 0 && (
          <section>
            <MainHeading accentColor={accentColor}>Achievements</MainHeading>
            <ul className="list-disc space-y-0.5 pl-5 text-gray-700">
              {data.achievements.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
};

export default SidebarTemplate;
