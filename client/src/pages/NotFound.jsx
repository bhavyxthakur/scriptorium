/**
 * Catch-all page for any URL that matches no route (see App.jsx), so a
 * mistyped or outdated link shows a clear message instead of a blank screen.
 * Styled like the "Resume not found" state in PublicResume.
 */
import { ArrowLeft, LayoutGrid } from "lucide-react";
import { Link } from "react-router-dom";
import Logo from "../components/ui/Logo";
import useTitle from "../lib/useTitle";
import useSignedIn from "../lib/useSignedIn";

const NotFound = () => {
  useTitle("Page not found");
  const signedIn = useSignedIn();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-5 text-center">
      <Logo />
      <p className="eyebrow mt-12">Error 404</p>
      <h1 className="heading mt-3 text-3xl sm:text-4xl">Page not found</h1>
      <p className="mt-3 max-w-sm text-bone-500">
        The page you're looking for doesn't exist or has moved. Check the address, or head back home.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        {signedIn && (
          <Link to="/app" className="btn btn-primary">
            <LayoutGrid className="size-4" /> Go to workspace
          </Link>
        )}
        <Link to="/" className={`btn ${signedIn ? "btn-ghost" : "btn-primary"}`}>
          <ArrowLeft className="size-4" /> Return home
        </Link>
      </div>
    </div>
  );
};

export default NotFound;
