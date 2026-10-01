/**
 * Brand logo: the icon mark plus the product name, linking home (or to `to`).
 * Used in SiteNav, Footer, Navbar, Login and PublicResume.
 */
import { Link } from "react-router-dom";
import { BRAND } from "../../configs/brand";

// Red tile with a folded-page glyph.
export const LogoMark = ({ className = "size-8" }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <rect width="32" height="32" rx="8" fill="#c81d25" />
    <path d="M10 7.5h8.5L23 12v12.5H10z" fill="#fff" />
    <path d="M18.5 7.5V12H23" fill="#f3c7c9" />
    <path d="M13 16h7M13 19h7M13 22h4.5" stroke="#c81d25" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

// size: "md" (default) or "sm" for compact headers.
const Logo = ({ to = "/", size = "md" }) => (
  <Link to={to} className="inline-flex items-center gap-2.5">
    <LogoMark className={size === "sm" ? "size-7" : "size-8"} />
    <span className={`font-semibold tracking-tight text-bone-50 ${size === "sm" ? "text-[0.95rem]" : "text-lg"}`}>
      {BRAND.name}
    </span>
  </Link>
);

export default Logo;
