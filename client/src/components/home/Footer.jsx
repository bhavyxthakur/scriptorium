/**
 * Landing page footer: logo, in-page section links, account links and the
 * copyright line (from configs/brand). Signed-in visitors see a workspace
 * link instead of Log in / Sign up, matching SiteNav. Rendered by pages/Home.
 */
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import Logo from "../ui/Logo";
import { BRAND } from "../../configs/brand";

const Footer = () => {
  const { user } = useSelector((state) => state.auth);

  return (
    <footer className="border-t border-ink-700">
      <div className="mx-auto flex max-w-7xl flex-col gap-10 px-5 py-12 md:flex-row md:items-start md:justify-between md:px-8">
        <div className="max-w-xs">
          <Logo />
          <p className="mt-4 text-sm leading-relaxed text-bone-500">
            AI-powered workspace to build, enhance, design and organise resumes.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-16 text-sm">
          <div>
            <p className="mb-3 font-medium text-bone-100">Product</p>
            <ul className="space-y-2 text-bone-500">
              <li><a href="#how-it-works" className="hover:text-bone-100">How it works</a></li>
              <li><a href="#features" className="hover:text-bone-100">Features</a></li>
              <li><a href="#enhancer" className="hover:text-bone-100">AI Enhancer</a></li>
              <li><a href="#templates" className="hover:text-bone-100">Templates</a></li>
              <li><a href="#workspace" className="hover:text-bone-100">Workspace</a></li>
            </ul>
          </div>
          <div>
            <p className="mb-3 font-medium text-bone-100">Account</p>
            <ul className="space-y-2 text-bone-500">
              {user ? (
                <li><Link to="/app" className="hover:text-bone-100">Go to workspace</Link></li>
              ) : (
                <>
                  <li><Link to="/login" className="hover:text-bone-100">Log in</Link></li>
                  <li><Link to="/signup" className="hover:text-bone-100">Sign up</Link></li>
                </>
              )}
            </ul>
          </div>
        </div>
      </div>

      <div className="border-t border-ink-700">
        <p className="mx-auto max-w-7xl px-5 py-6 text-xs text-bone-700 md:px-8">
          © {BRAND.year} {BRAND.name}. Designed and built by {BRAND.author}.
        </p>
      </div>
    </footer>
  );
};

export default Footer;
