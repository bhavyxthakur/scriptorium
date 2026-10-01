/**
 * Landing page hero, adapted from the shadcn/ui "animated hero" component.
 *
 * A headline whose last word rotates every two seconds, a one-paragraph
 * explanation of the product and the two account actions — Log in and Sign up
 * (a single "Go to workspace" button once signed in). Rendered by pages/Home.
 *
 * Accessibility: the rotating word is decorative, so screen readers get the
 * sentence once from a visually hidden copy, and visitors who ask their system
 * for reduced motion see one static word instead of the animation.
 */
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, LogIn, MoveRight } from "lucide-react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

// Words that complete "Build a resume that gets you …". The first one is the
// static word shown with reduced motion and the one read by screen readers.
const TITLES = ["hired", "noticed", "shortlisted", "interviews", "ahead"];
const ROTATE_EVERY_MS = 2000;

function Hero() {
  const [titleNumber, setTitleNumber] = useState(0);
  const reduceMotion = useReducedMotion();
  const { user } = useSelector((state) => state.auth);

  useEffect(() => {
    if (reduceMotion) return;
    const timeoutId = setTimeout(() => setTitleNumber((n) => (n + 1) % TITLES.length), ROTATE_EVERY_MS);
    return () => clearTimeout(timeoutId);
  }, [titleNumber, reduceMotion]);

  return (
    <section className="relative overflow-hidden border-b border-ink-700">
      {/* faint grid + a single restrained red wash */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            "linear-gradient(to right, #18181c 1px, transparent 1px), linear-gradient(to bottom, #18181c 1px, transparent 1px)",
          backgroundSize: "56px 56px",
          maskImage: "radial-gradient(ellipse 70% 60% at 50% 0%, #000 40%, transparent 100%)",
        }}
      />
      <div className="pointer-events-none absolute -top-48 left-1/2 h-96 w-[720px] max-w-full -translate-x-1/2 rounded-full bg-accent-600/15 blur-[120px]" />

      <div className="relative mx-auto flex max-w-7xl flex-col items-center justify-center gap-8 px-5 py-20 md:px-8 lg:py-32">
        <Button asChild variant="secondary" size="sm" className="gap-3 rounded-full border border-ink-600">
          <a href="#enhancer">
            New: AI review with job-description matching <MoveRight className="size-4" />
          </a>
        </Button>

        <div className="flex flex-col gap-5">
          <h1 className="max-w-5xl text-center text-4xl font-normal tracking-tighter text-bone-50 sm:text-5xl lg:text-6xl xl:text-7xl">
            <span className="sr-only">Build a resume that gets you {TITLES[0]}</span>
            <span aria-hidden="true">
              <span className="block lg:whitespace-nowrap">Build a resume that gets you</span>
              <span className="relative flex w-full justify-center overflow-hidden text-center md:pb-4 md:pt-1">
                &nbsp;
                {TITLES.map((title, index) => (
                  <motion.span
                    key={title}
                    className="absolute font-semibold text-accent-500"
                    initial={reduceMotion ? false : { opacity: 0, y: "-100" }}
                    transition={{ type: "spring", stiffness: 50 }}
                    animate={
                      titleNumber === index
                        ? { y: 0, opacity: 1 }
                        : { y: titleNumber > index ? -150 : 150, opacity: 0 }
                    }
                  >
                    {title}
                  </motion.span>
                ))}
              </span>
            </span>
          </h1>

          <p className="mx-auto max-w-2xl text-center text-lg leading-relaxed tracking-tight text-muted-foreground md:text-xl">
            Scriptorium is a free resume builder. Write a resume from scratch or upload the one you
            have, let the AI score it and suggest improvements, choose a design, and keep every version
            organised in folders.
          </p>
        </div>

        <div className="flex flex-wrap justify-center gap-3">
          {user ? (
            <Button asChild size="lg">
              <Link to="/app">
                Go to workspace <ArrowRight className="size-4" />
              </Link>
            </Button>
          ) : (
            <>
              <Button asChild size="lg" variant="outline">
                <Link to="/login">
                  Log in <LogIn className="size-4" />
                </Link>
              </Button>
              <Button asChild size="lg">
                <Link to="/signup">
                  Sign up <MoveRight className="size-4" />
                </Link>
              </Button>
            </>
          )}
        </div>
        {!user && <p className="-mt-3 text-sm text-bone-500">Free to use · No credit card required</p>}
      </div>
    </section>
  );
}

export { Hero };
