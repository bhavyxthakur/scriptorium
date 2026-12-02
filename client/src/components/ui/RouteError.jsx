/**
 * Error screen for the router (App.jsx `errorElement`).
 *
 * Two common causes in production:
 *   - the site was redeployed while this tab was open, so a page's code file
 *     (a hashed chunk) no longer exists → reloading fetches the new version;
 *   - an unexpected error while rendering a page.
 * Either way the user gets a branded message and a way forward instead of
 * React Router's developer error page.
 */
import { RotateCw } from "lucide-react";
import { useRouteError } from "react-router-dom";
import Logo from "./Logo";

const isStaleBuild = (error) =>
  /dynamically imported module|Importing a module script failed|Failed to fetch|error loading/i.test(
    String(error?.message || error),
  );

const RouteError = () => {
  const error = useRouteError();
  if (import.meta.env.DEV) console.error(error);
  const stale = isStaleBuild(error);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-5 text-center">
      <Logo />
      <p className="eyebrow mt-12">{stale ? "Update available" : "Something went wrong"}</p>
      <h1 className="heading mt-3 text-3xl sm:text-4xl">
        {stale ? "A new version of Scriptorium is ready" : "This page couldn't be displayed"}
      </h1>
      <p className="mt-3 max-w-md text-bone-500">
        {stale
          ? "Reload the page to continue. Your saved resumes are safe."
          : "Reloading usually fixes it. Your saved resumes are safe."}
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button onClick={() => window.location.reload()} className="btn btn-primary">
          <RotateCw className="size-4" /> Reload
        </button>
        <a href="/" className="btn btn-ghost">
          Go home
        </a>
      </div>
    </div>
  );
};

export default RouteError;
