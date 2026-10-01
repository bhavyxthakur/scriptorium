/**
 * Resume template: "Elegant" (registry id "elegant" in configs/design.js).
 * A centred, refined layout: spaced capitals for headings between fine rules,
 * italic company names and quiet dates. Pairs well with the serif typefaces.
 *
 * Props: `data` (the resume object) and `accentColor`. The typeface is
 * applied by the wrapper (ResumePreview / ScaledResume), not here.
 */
import { toHref } from "../configs/links";
import { formatMonth, summaryTitle } from "../configs/resume";
import { contactItems, dateRange, degreeText, lines } from "./parts";

const Section = ({ title, accentColor, children }) => (
  <section className="mt-5">
    <h2 className="mb-3 flex items-center gap-4 text-[11px] font-semibold uppercase tracking-[0.3em] text-gray-700">
      <span className="h-px flex-1 bg-gray-300" />
      <span style={{ color: accentColor }}>{title}</span>
      <span className="h-px flex-1 bg-gray-300" />
    </h2>
    {children}
  </section>
);

// One dated entry: bold title, italic subtitle, dates on the right, then bullet lines.
const Entry = ({ title, subtitle, dates, text, link }) => (
  <div>
    <div className="flex items-baseline justify-between gap-4">
      <p className="font-semibold text-gray-900">
        {link ? (
          <a href={link} target="_blank" rel="noopener noreferrer" className="underline decoration-gray-300 underline-offset-2">
            {title}
          </a>
        ) : (
          title
        )}
        {subtitle && <span className="font-normal italic text-gray-600">, {subtitle}</span>}
      </p>
      {dates && <p className="shrink-0 text-xs tracking-wide text-gray-500">{dates}</p>}
    </div>
    {lines(text).length > 0 && (
      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-gray-700">
        {lines(text).map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
    )}
  </div>
);

const ElegantTemplate = ({ data, accentColor }) => {
  const p = data.personal_info || {};

  return (
    <div className="bg-white px-12 py-10 text-[13.5px] leading-relaxed text-gray-800">
      <header className="text-center">
        <h1 className="text-[2.1rem] font-normal tracking-[0.12em] text-gray-900 uppercase">{p.full_name || "Your Name"}</h1>
        {p.profession && <p className="mt-1 text-xs uppercase tracking-[0.35em]" style={{ color: accentColor }}>{p.profession}</p>}
        <div className="mx-auto mt-4 h-px w-24" style={{ backgroundColor: accentColor }} />
        <p className="mt-3 flex flex-wrap justify-center gap-x-2 text-xs text-gray-600">
          {contactItems(data).map(({ key, text, href }, i) => (
            <span key={key} className="inline-flex items-center gap-2">
              {i > 0 && <span className="text-gray-300">|</span>}
              {href ? (
                <a href={href} target="_blank" rel="noopener noreferrer" className="[overflow-wrap:anywhere]">
                  {text}
                </a>
              ) : (
                <span>{text}</span>
              )}
            </span>
          ))}
        </p>
      </header>

      {data.professional_summary && (
        <Section title={summaryTitle(data)} accentColor={accentColor}>
          <p className="text-center text-gray-700">{data.professional_summary}</p>
        </Section>
      )}

      {data.experience?.length > 0 && (
        <Section title="Experience" accentColor={accentColor}>
          <div className="space-y-3">
            {data.experience.map((exp, i) => (
              <Entry key={i} title={exp.position} subtitle={exp.company} dates={dateRange(exp.start_date, exp.end_date, exp.is_current)} text={exp.description} />
            ))}
          </div>
        </Section>
      )}

      {data.education?.length > 0 && (
        <Section title="Education" accentColor={accentColor}>
          <div className="space-y-2">
            {data.education.map((edu, i) => (
              <Entry
                key={i}
                title={degreeText(edu)}
                subtitle={[edu.institution, edu.gpa && `GPA ${edu.gpa}`].filter(Boolean).join(" · ")}
                dates={formatMonth(edu.graduation_date)}
              />
            ))}
          </div>
        </Section>
      )}

      {data.project?.length > 0 && (
        <Section title="Projects" accentColor={accentColor}>
          <div className="space-y-3">
            {data.project.map((proj, i) => (
              <Entry key={i} title={proj.name} subtitle={proj.type} text={proj.description} link={toHref(proj.link)} />
            ))}
          </div>
        </Section>
      )}

      {data.skills?.length > 0 && (
        <Section title="Skills" accentColor={accentColor}>
          <p className="text-center text-gray-700">{data.skills.join("  ·  ")}</p>
        </Section>
      )}

      {data.certification?.length > 0 && (
        <Section title="Certifications" accentColor={accentColor}>
          <div className="space-y-2">
            {data.certification.map((cert, i) => (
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
      )}

      {data.achievements?.length > 0 && (
        <Section title="Achievements" accentColor={accentColor}>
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

export default ElegantTemplate;
