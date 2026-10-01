/**
 * Resume template: "Corporate ATS" (registry id "corporateATSTemplate" in configs/design.js).
 * Layout optimised for applicant-tracking systems. Shows the profile photo when one is set.
 *
 * Props: `data` (the resume object) and `accentColor`. The typeface is
 * applied by the wrapper (ResumePreview / ScaledResume), not here.
 */
import { ExternalLink } from "lucide-react";
import { toHref } from "../configs/links";
import { formatMonth, isFresher } from "../configs/resume";
import { contactItems } from "./parts";

const CorporateATSTemplate = ({ data, accentColor }) => {

  return (
    <div className="max-w-4xl mx-auto p-7 bg-white text-gray-800 leading-relaxed">
      <header className="mb-3 flex items-center gap-4">
        {data.personal_info?.image && (
          <img
            src={data.personal_info.image}
            alt="profile"
            className="w-20 h-20 rounded-full object-cover"
            style={{ backgroundColor: accentColor }}
          />
        )}
        <div>
          <h1 className="text-3xl font-semibold">
            {data.personal_info?.full_name || "Your Name"}
          </h1>
          <p className="text-sm text-gray-600">
            {data.personal_info?.profession || ""}
          </p>
          <div className="flex flex-wrap gap-x-2 gap-y-1 text-sm text-gray-600">
            {contactItems(data).map(({ key, text, href }) => (
              <span key={key} className="inline-flex items-center gap-1">
                <span aria-hidden="true">•</span>
                {href ? (
                  <a target="_blank" rel="noopener noreferrer" href={href} className="break-all">
                    {text}
                  </a>
                ) : (
                  <span>{text}</span>
                )}
              </span>
            ))}
          </div>
        </div>
      </header>

      {data.professional_summary && (
        <section className="mb-1">
          <>
            <h2
              style={{ color: accentColor }}
              className="text-sm font-semibold uppercase"
            >
              {isFresher(data) ? "Career Objective" : "Professional Summary"}
            </h2>
            <p className="text-gray-700 text-sm">{data.professional_summary}</p>
          </>
        </section>
      )}

      {data.experience && data.experience.length > 0 && (
        <section className="mb-1">
          <h2
            style={{ color: accentColor }}
            className="text-sm font-semibold uppercase"
          >
            Professional Experience
          </h2>
          <div>
            {data.experience.map((exp, i) => (
              <div key={i}>
                <div className="flex justify-between items-start">
                  <div>
                    <div className="font-semibold">{exp.position}</div>
                    <div className="text-sm text-gray-600 font-semibold">
                      {exp.company}
                    </div>
                  </div>
                  <div className="text-sm text-gray-500">
                    {formatMonth(exp.start_date)} -{" "}
                    {exp.is_current ? "Present" : formatMonth(exp.end_date)}
                  </div>
                </div>
                {exp.description && (
                  <div className="text-gray-700 whitespace-pre-line text-sm">
                    {exp.description}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {data.project && data.project.length > 0 && (
        <section className="mb-1">
          <h2
            style={{ color: accentColor }}
            className="text-sm font-semibold uppercase"
          >
            Projects
          </h2>
          <div>
            {data.project.map((p, i) => (
              <div key={i}>
                <div className="font-medium">
                  {p.name}
                  {p.link && (
                    <span className="text-gray-600 font-normal cursor-pointer">
                      <a
                        href={toHref(p.link)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center"
                      >
                        <ExternalLink size={12} className="ml-1 opacity-75" />
                      </a>
                    </span>
                  )}
                </div>
                <div className="text-sm text-gray-600">{p.description}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {data.education && data.education.length > 0 && (
        <section className="mb-1">
          <h2
            style={{ color: accentColor }}
            className="text-sm font-semibold uppercase"
          >
            Education
          </h2>
          <div>
            {data.education.map((edu, i) => (
              <div key={i} className="flex justify-between items-start">
                <div>
                  <div className="font-medium">
                    {edu.degree}
                    {edu.field ? ` in ${edu.field}` : ""}
                  </div>
                  <div className="text-sm text-gray-600">{edu.institution}</div>
                </div>
                <div className="text-sm text-gray-500">
                  {formatMonth(edu.graduation_date)}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {data.skills && data.skills.length > 0 && (
        <section className="mb-1">
          <h2
            style={{ color: accentColor }}
            className="text-sm font-semibold uppercase"
          >
            Core Skills
          </h2>
          <div className="text-sm text-gray-700 flex flex-wrap gap-1">
            {data.skills.map((s, idx) => (
              <div key={idx} className="px-0.5 rounded text-sm">
                {s}
              </div>
            ))}
          </div>
        </section>
      )}

      {data.certification && data.certification.length > 0 && (
        <section>
          <h2
            style={{ color: accentColor }}
            className="text-sm font-semibold uppercase"
          >
            Certifications
          </h2>

          <div className="space-y-1">
            {data.certification.map((cert, index) => {
              return (
                <div key={index} className="flex space-x-2">
                  <div className="grow">
                    <h3 className="text-sm text-gray-900 leading-tight flex justify-between items-center">
                      {cert.credential_url ? (
                        <div className="flex items-center font-medium">
                          {cert.certificate_name}

                          <p className="text-sm italic ml-1">
                            {cert.issuer}
                          </p>
                          <a
                            href={toHref(cert.credential_url)}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <ExternalLink
                              size={12}
                              className="ml-1 opacity-75 shrink-0"
                            />
                          </a>
                        </div>
                      ) : (
                        cert.certificate_name
                      )}

                      <p className="text-sm text-gray-500 shrink-0">
                        {formatMonth(cert.issue_date)}
                      </p>
                    </h3>

                    {cert.description && (
                      <p className="text-xs text-zinc-700 italic">
                        {cert.description}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {data.achievements?.length > 0 && (
        <section>
          <h2
                    style={{ color: accentColor }}
                    className="text-sm font-semibold uppercase"
                  >
                    Achievements
                  </h2>
          <ul className="list-disc space-y-0.5 pl-5 text-sm text-gray-700">
            {data.achievements.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};

export default CorporateATSTemplate;
