/**
 * Landing page: closing call-to-action banner with Sign up / Log in links.
 * Signed-in visitors get a single "Go to workspace" button instead, matching
 * SiteNav. Rendered by pages/Home.
 */
import { ArrowRight } from "lucide-react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";

const CallToAction = () => {
  const { user } = useSelector((state) => state.auth);

  return (
    <section className="mx-auto max-w-7xl px-5 py-24 md:px-8">
      <div className="panel panel-accent relative overflow-hidden px-6 py-16 text-center sm:px-12">
        <div className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-48 max-w-lg rounded-full bg-accent-600/20 blur-[90px]" />
        <h2 className="heading relative text-3xl sm:text-4xl">Start building your resume today</h2>
        <p className="relative mx-auto mt-4 max-w-md text-bone-300">
          It's free and takes a few minutes. Your work is saved and organised in your workspace.
        </p>
        <div className="relative mt-8 flex flex-wrap justify-center gap-3">
          {user ? (
            <Link to="/app" className="btn btn-primary btn-lg">
              Go to workspace <ArrowRight className="size-4" />
            </Link>
          ) : (
            <>
              <Link to="/signup" className="btn btn-primary btn-lg">
                Sign up free <ArrowRight className="size-4" />
              </Link>
              <Link to="/login" className="btn btn-ghost btn-lg">
                Log in
              </Link>
            </>
          )}
        </div>
      </div>
    </section>
  );
};

export default CallToAction;
