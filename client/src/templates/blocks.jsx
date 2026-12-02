/**
 * Shared building blocks for the resume templates. Each template keeps its own
 * look (colours, headings, layout); these make the parts every template has —
 * bullets, dates, links, certification lines, the contact line — render the
 * same data the same way, without empty lists, "()" or stray separators.
 *
 * `data-keep` marks a block the PDF export (lib/pdf.js) and print CSS try not
 * to split across pages.
 */
import { ExternalLink } from "lucide-react";
import { toHref } from "../configs/links";
import { formatMonth } from "../configs/resume";
import { contactItems, lines, opensInNewTab, textItems } from "./parts";

/** An <a> with the right target/rel: web links open in a new tab, mailto:/tel: don't. */
export const ExtLink = ({ href, children, ...rest }) =>
  opensInNewTab(href) ? (
    <a href={href} target="_blank" rel="noopener noreferrer" {...rest}>
      {children}
    </a>
  ) : (
    <a href={href} {...rest}>
      {children}
    </a>
  );

/**
 * Bullet list of a description's lines (or of an array via `items`).
 * Renders nothing when there is nothing to list. `tight` drops the spacing
 * (dense templates).
 */
export const Bullets = ({ text, items, className = "", style, tight = false }) => {
  const list = items ? textItems(items) : lines(text);
  if (!list.length) return null;
  return (
    <ul className={`list-disc pl-[18px] ${tight ? "mt-0.5" : "mt-1 space-y-[2px]"} ${className}`} style={style}>
      {list.map((line, i) => (
        <li key={i}>{line}</li>
      ))}
    </ul>
  );
};

/** A date or date range that never wraps or shrinks; nothing when empty. */
export const DateText = ({ children, className = "", style }) =>
  children ? (
    <span className={`shrink-0 whitespace-nowrap ${className}`} style={style}>
      {children}
    </span>
  ) : null;

/** Title row: content on the left (may wrap), date on the right (never wraps). */
export const EntryHead = ({ children, date, dateClassName = "text-[12px] text-gray-500", className = "" }) => (
  <div className={`flex items-baseline justify-between gap-4 ${className}`}>
    <div className="min-w-0">{children}</div>
    <DateText className={dateClassName}>{date}</DateText>
  </div>
);

/** Small external-link icon after a title; nothing when the link is missing or unsafe. */
export const LinkIcon = ({ url, label, color }) => {
  const href = toHref(url);
  if (!href) return null;
  return (
    <ExtLink href={href} aria-label={label} title={label} className="ml-1 inline-flex align-[-1px]">
      <ExternalLink className="size-3" style={{ color }} />
    </ExtLink>
  );
};

/** "Project name · Type ↗" — type and link only when present. */
export const ProjectTitle = ({ proj, color, className = "font-semibold text-gray-900", typeClassName = "font-normal text-gray-500" }) => {
  const name = (proj.name || "").trim();
  const type = (proj.type || "").trim();
  return (
    <p className={className}>
      {name}
      {type && <span className={typeClassName}>{name ? " · " : ""}{type}</span>}
      <LinkIcon url={proj.link} label={`${name || "Project"} link`} color={color} />
    </p>
  );
};

/**
 * One certification: bold name, " — issuer", link icon if there is a
 * credential URL, issue date on the right, optional description below.
 */
export const CertLine = ({
  cert,
  color,
  nameClassName = "font-semibold text-gray-900",
  issuerClassName = "text-gray-600",
  dateClassName = "text-[12px] text-gray-500",
  descriptionClassName = "text-gray-600",
  stacked = false,
}) => {
  const name = (cert.certificate_name || "").trim();
  const issuer = (cert.issuer || "").trim();
  const description = (cert.description || "").trim();
  const date = formatMonth(cert.issue_date);
  const link = <LinkIcon url={cert.credential_url} label={`${name || "Certificate"} credential`} color={color} />;

  // Narrow columns: name on its own line, then "issuer · date" below.
  if (stacked) {
    return (
      <div data-keep>
        <p>
          {name && <span className={nameClassName}>{name}</span>}
          {link}
        </p>
        {(issuer || date) && (
          <p className={issuerClassName}>
            {issuer}
            {date && <span className={dateClassName}>{issuer ? " · " : ""}{date}</span>}
          </p>
        )}
        {description && <p className={descriptionClassName}>{description}</p>}
      </div>
    );
  }

  return (
    <div data-keep>
      <EntryHead date={date} dateClassName={dateClassName}>
        <p>
          {name && <span className={nameClassName}>{name}</span>}
          {issuer && <span className={issuerClassName}>{name ? " — " : ""}{issuer}</span>}
          {link}
        </p>
      </EntryHead>
      {description && <p className={descriptionClassName}>{description}</p>}
    </div>
  );
};

/**
 * The contact line: email, phone, location and links with a visible
 * separator between items. Each item wraps as a whole ("Leet / Code" never
 * splits). `icons` shows each item's icon, coloured `iconColor`.
 *
 * Left-aligned lines hide the separator that would otherwise start a wrapped
 * line: every item carries a leading separator, the row is shifted left by one
 * separator width and the overflow is clipped. Centred lines (`center`) put
 * the separator between items instead. `separator={null}` drops separators
 * (space the items with gap classes in `className`).
 */
export const ContactLine = ({ data, className = "", center = false, separator = "·", separatorClassName = "text-gray-400", icons = false, iconColor, linkClassName = "" }) => {
  const items = contactItems(data);
  if (!items.length) return null;
  const content = ({ icon: Icon, text, href }) => (
    <>
      {icons && <Icon className="mr-1 size-3.5 shrink-0 self-center" style={{ color: iconColor }} aria-hidden="true" />}
      {href ? (
        <ExtLink href={href} className={linkClassName}>
          {text}
        </ExtLink>
      ) : (
        <span>{text}</span>
      )}
    </>
  );

  if (!separator) {
    return (
      <p className={`flex flex-wrap ${className}`}>
        {items.map((item) => (
          <span key={item.key} className="inline-flex items-baseline">
            {content(item)}
          </span>
        ))}
      </p>
    );
  }

  if (center) {
    return (
      <p className={`flex flex-wrap justify-center ${className}`}>
        {items.map((item, i) => (
          <span key={item.key} className="inline-flex items-baseline">
            {i > 0 && (
              <span aria-hidden="true" className={`mx-2 ${separatorClassName}`}>
                {separator}
              </span>
            )}
            {content(item)}
          </span>
        ))}
      </p>
    );
  }

  return (
    <div className={`overflow-hidden ${className}`}>
      <p className="-ml-5 flex flex-wrap">
        {items.map((item) => (
          <span key={item.key} className="inline-flex items-baseline">
            <span aria-hidden="true" className={`inline-block w-5 shrink-0 text-center ${separatorClassName}`}>
              {separator}
            </span>
            {content(item)}
          </span>
        ))}
      </p>
    </div>
  );
};
