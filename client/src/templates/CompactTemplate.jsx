/**
 * Resume template: "Compact" (registry id "compact" in configs/design.js).
 * A dense, ATS-friendly single column that fits a lot on one page: left
 * aligned, headings with an accent bar, dates on the right, skills inline.
 *
 * Props: `data` (the resume object) and `accentColor`. The typeface is
 * applied by the wrapper (ResumePreview / ScaledResume), not here.
 */
import { toHref } from "../configs/links";
import { formatMonth, isFresher, summaryTitle } from "../configs/resume";
import { contactItems, dateRange, degreeText, lines } from "./parts";

const Section = ({ title, accentColor, children }) => (
  <section className="mt-3">
    <h2 className="mb-1.5 border-l-4 pl-2 text-[12px] font-bold uppercase tracking-wider text-gray-900" style={{ borderColor: accentColor }}>
      {title}
    </h2>
    {children}
  </section>
);

// Title on the left, dates on the right, optional second line and bullets.
const Row = ({ title, meta, dates, text, link }) => (
  <div className="mb-1.5">
    <div className="flex items-baseline justify-between gap-3">
      <p>
        {link ? (
          <a href={link} target="_blank" rel="noopener noreferrer" className="font-semibold text-gray-900 underline decoration-gray-300 underline-offset-2">
            {title}
          </a>
        ) : (
          <span className="font-semibold text-gray-900">{title}</span>
        )}
        {meta && <span className="text-gray-600"> | {meta}</span>}
      </p>
      {dates && <p className="shrink-0 text-[11px] text-gray-500">{dates}</p>}
    </div>
    {lines(text).length > 0 && (
      <ul className="list-disc pl-4 text-gray-700">
        {lines(text).map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
    )}
  </div>
);

const CompactTemplate = ({ data, accentColor }) => {
  const p = data.personal_info || {};
  const fresher = isFresher(data);

  const experience = data.experience?.length > 0 && (
    <Section title={fresher ? "Internships & Experience" : "Experience"} accentColor={accentColor}>
      {data.experience.map((exp, i) => (
        <Row key={i} title={exp.position} meta={exp.company} dates={dateRange(exp.start_date, exp.end_date, exp.is_current)} text={exp.description} />
      ))}
    </Section>
  );
  const education = data.education?.length > 0 && (
    <Section title="Education" accentColor={accentColor}>
      {data.education.map((edu, i) => (
        <Row
          key={i}
          title={degreeText(edu)}
          meta={[edu.institution, edu.gpa && `GPA ${edu.gpa}`].filter(Boolean).join(" | ")}
          dates={formatMonth(edu.graduation_date)}
        />
      ))}
    </Section>
  );

  return (
    <div className="bg-white px-9 py-7 text-[12.5px] leading-snug text-gray-800">
      <header className="border-b-2 pb-2" style={{ borderColor: accentColor }}>
        <h1 className="text-[1.7rem] font-bold leading-tight text-gray-900">{p.full_name || "Your Name"}</h1>
        {p.profession && <p className="text-sm font-medium" style={{ color: accentColor }}>{p.profession}</p>}
        <p className="mt-1 text-[11.5px] text-gray-600">
          {contactItems(data).map(({ key, text, href }, i) => (
            // inline-block: wrap between items, never inside one ("Leet / Code")
            <span key={key} className="inline-block">
              {i > 0 && <span className="mx-1.5 text-gray-300">·</span>}
              {href ? (
                <a href={href} target="_blank" rel="noopener noreferrer">
                  {text}
                </a>
              ) : (
                text
              )}
            </span>
          ))}
        </p>
      </header>

      {data.professional_summary && (
        <Section title={summaryTitle(data)} accentColor={accentColor}>
          <p className="text-gray-700">{data.professional_summary}</p>
        </Section>
      )}

      {data.skills?.length > 0 && (
        <Section title="Skills" accentColor={accentColor}>
          <p className="text-gray-700">{data.skills.join(", ")}</p>
        </Section>
      )}

      {/* Freshers lead with education; experienced candidates with experience. */}
      {fresher ? education : experience}

      {data.project?.length > 0 && (
        <Section title="Projects" accentColor={accentColor}>
          {data.project.map((proj, i) => (
            <Row key={i} title={proj.name} meta={proj.type} text={proj.description} link={toHref(proj.link)} />
          ))}
        </Section>
      )}

      {fresher ? experience : education}

      {data.certification?.length > 0 && (
        <Section title="Certifications" accentColor={accentColor}>
          {data.certification.map((cert, i) => (
            <Row key={i} title={cert.certificate_name} meta={cert.issuer} dates={formatMonth(cert.issue_date)} text={cert.description} link={toHref(cert.credential_url)} />
          ))}
        </Section>
      )}

      {data.achievements?.length > 0 && (
        <Section title="Achievements" accentColor={accentColor}>
          <ul className="list-disc pl-4 text-gray-700">
            {data.achievements.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
};

export default CompactTemplate;
