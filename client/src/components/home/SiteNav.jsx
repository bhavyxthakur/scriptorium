/**
 * Landing page header: logo, in-page section links and account buttons, with
 * a full-screen menu on small screens (closes on Escape, and locks the page
 * scroll while open). Signed-in visitors get a single
 * "Go to workspace" button instead of Log in / Sign up.
 * Rendered by pages/Home.
 */
import { MenuIcon, XIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import Logo from "../ui/Logo";

// In-page anchors; each must match a section id on the landing page.
const LINKS = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#features", label: "Features" },
  { href: "#enhancer", label: "AI Enhancer" },
  { href: "#templates", label: "Templates" },
  { href: "#workspace", label: "Workspace" },
];

const SiteNav = () => {
  const [open, setOpen] = useState(false);
  const { user } = useSelector((state) => state.auth);

  // While the full-screen menu is open: Escape closes it, and the page behind
  // is locked so touch scrolling doesn't move the (hidden) landing page. The
  // previous overflow value is restored on close or unmount.
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <header className="sticky top-0 z-40 border-b border-ink-700 bg-ink-950/80 backdrop-blur-md">
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 md:px-8">
        <Logo />

        <div className="hidden items-center gap-8 md:flex">
          {LINKS.map((link) => (
            <a key={link.href} href={link.href} className="text-sm text-bone-300 transition-colors hover:text-bone-50">
              {link.label}
            </a>
          ))}
        </div>

        <div className="hidden items-center gap-2 md:flex">
          {user ? (
            <Link to="/app" className="btn btn-primary">
              Go to workspace
            </Link>
          ) : (
            <>
              <Link to="/login" className="btn btn-quiet">
                Log in
              </Link>
              <Link to="/signup" className="btn btn-primary">
                Sign up
              </Link>
            </>
          )}
        </div>

        <button onClick={() => setOpen(true)} className="text-bone-100 md:hidden" aria-label="Open menu">
          <MenuIcon className="size-6" />
        </button>
      </nav>

      {open && (
        <div
          className="fixed inset-0 z-50 flex flex-col gap-2 overflow-y-auto bg-ink-950 px-5 pt-5 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
        >
          <div className="mb-6 flex items-center justify-between">
            <Logo />
            <button onClick={() => setOpen(false)} className="text-bone-300" aria-label="Close menu">
              <XIcon className="size-6" />
            </button>
          </div>
          {LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              className="border-b border-ink-700 py-4 text-lg text-bone-100"
            >
              {link.label}
            </a>
          ))}
          {user ? (
            <Link to="/app" className="btn btn-primary btn-lg mt-6">
              Go to workspace
            </Link>
          ) : (
            <div className="mt-6 grid gap-3">
              <Link to="/signup" className="btn btn-primary btn-lg">
                Sign up
              </Link>
              <Link to="/login" className="btn btn-ghost btn-lg">
                Log in
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
};

export default SiteNav;
