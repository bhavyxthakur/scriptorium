/**
 * Catch-all page for any URL that matches no route (see App.jsx), so a
 * mistyped or outdated link shows a clear message instead of a blank screen.
 * Styled like the "Resume not found" state in PublicResume.
 */
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import Logo from "../components/ui/Logo";

const NotFound = () => {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-5 text-center">
      <Logo />
      <p className="eyebrow mt-12">Error 404</p>
      <h1 className="heading mt-3 text-3xl sm:text-4xl">Page not found</h1>
      <p className="mt-3 max-w-sm text-bone-500">
        The page you're looking for doesn't exist or has moved. Check the address, or head back home.
      </p>
      <Link to="/" className="btn btn-primary mt-8">
        <ArrowLeft className="size-4" /> Return home
      </Link>
    </div>
  );
};

export default NotFound;
