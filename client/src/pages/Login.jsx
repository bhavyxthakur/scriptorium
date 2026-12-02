/**
 * Log in / Sign up screen.
 *
 * Shown in two ways:
 *   - at its own URLs, /login and /signup (pages/AuthPage.jsx), linked from the
 *     landing page;
 *   - in place of any /app/* page while signed out (AppLayout), so after
 *     logging in the user lands on the page they asked for.
 * `mode` ("login" | "register") picks the starting form; without it, an old
 * `?state=register` / `?state=login` link is honoured, and the default is Log in.
 * On success the token is stored in localStorage and the session is put in
 * Redux, at which point the surrounding page swaps in the workspace.
 */
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, Loader2 } from "lucide-react";
import { useState } from "react";
import { useDispatch } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import api, { errorMessage } from "../configs/api";
import useTitle from "../lib/useTitle";
import { login } from "../app/features/authSlice";
import Logo from "../components/ui/Logo";
import ScaledResume from "../components/resume/ScaledResume";
import { SAMPLE_RESUME } from "../configs/sampleResume";

const HIGHLIGHTS = [
  "Build or import resumes from PDF",
  "AI review with job-description matching",
  "Templates, colours and fonts",
  "Folders to keep every version organised",
];

// The two forms, in switcher order; `path` is the standalone URL of each.
const MODES = [
  { id: "login", label: "Log in", path: "/login" },
  { id: "register", label: "Sign up", path: "/signup" },
];

const Login = ({ mode }) => {
  // Only read once, for the initial form; the switcher changes it afterwards.
  const urlState = new URLSearchParams(window.location.search).get("state");
  const [state, setState] = useState(mode || (urlState === "register" ? "register" : "login"));
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [formData, setFormData] = useState({ name: "", email: "", password: "" });

  const dispatch = useDispatch();
  const navigate = useNavigate();
  const isLogin = state === "login";
  useTitle(isLogin ? "Log in" : "Sign up");

  // Switch forms, keeping what was typed. On /login and /signup the address bar
  // follows along (replace, so Back still leaves the page in one step).
  const switchTo = (next) => {
    setState(next);
    if (mode) navigate(MODES.find((m) => m.id === next).path, { replace: true });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      // Normalise the email so " Jane@Example.com" and "jane@example.com" hit the same account.
      // `state` doubles as the endpoint name: /api/users/login or /api/users/register.
      const payload = { ...formData, email: formData.email.trim().toLowerCase() };
      const { data } = await api.post(`/api/users/${state}`, payload);
      localStorage.setItem("token", data.token);
      dispatch(login(data));
      toast.success(isLogin ? "Logged in" : "Account created");
    } catch (error) {
      const message = errorMessage(error);
      toast.error(message);
      // Signing up with a registered email: switch to Log in, keep the email
      if (!isLogin && /already exists/i.test(message)) {
        switchTo("login");
        setFormData((prev) => ({ ...prev, password: "" }));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  // Form fields for the current mode; "Full name" is only asked for when signing up.
  const fields = [
    !isLogin && { name: "name", type: "text", label: "Full name", placeholder: "Jane Smith", autoComplete: "name", maxLength: 80 },
    { name: "email", type: "email", label: "Email", placeholder: "you@example.com", autoComplete: "email", maxLength: 254 },
    {
      name: "password",
      type: "password",
      label: "Password",
      placeholder: isLogin ? "Your password" : "At least 6 characters",
      autoComplete: isLogin ? "current-password" : "new-password",
      maxLength: 72,
    },
  ].filter(Boolean);

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Form */}
      <main className="flex flex-col px-5 py-8 sm:px-10">
        <div className="flex items-center justify-between">
          <Logo />
          <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-bone-500 hover:text-bone-100">
            <ArrowLeft className="size-4" /> Back to home
          </Link>
        </div>

        <div className="flex flex-1 items-center justify-center py-12">
          <div className="w-full max-w-sm animate-rise">
            {/* Log in | Sign up switcher */}
            <div role="tablist" aria-label="Account" className="grid grid-cols-2 rounded-lg border border-ink-600 bg-ink-900 p-1">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={state === m.id}
                  onClick={() => switchTo(m.id)}
                  className={`rounded-md py-2 text-sm font-medium transition-colors ${
                    state === m.id ? "bg-ink-700 text-bone-50 shadow-sm" : "text-bone-500 hover:text-bone-100"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="mt-8">
              <h1 className="heading text-2xl">{isLogin ? "Log in to your account" : "Create your account"}</h1>
              <p className="mt-2 text-sm text-bone-500">
                {isLogin ? "Welcome back. Enter your email and password to continue." : "Free to use. No credit card required."}
              </p>

              <div className="mt-8 space-y-4">
                {fields.map(({ label, ...field }, i) => (
                  <div key={field.name}>
                  <label className="block">
                    <span className="label">{label}</span>
                    <span className="relative block">
                      <input
                        {...field}
                        type={field.name === "password" && showPassword ? "text" : field.type}
                        value={formData[field.name]}
                        onChange={handleChange}
                        className={`field py-2.5 ${field.name === "password" ? "pr-10" : ""}`}
                        autoCapitalize="none"
                        spellCheck={false}
                        autoFocus={i === 0}
                        aria-describedby={field.name === "password" && !isLogin ? "password-hint" : undefined}
                        required
                        minLength={field.name === "password" && !isLogin ? 6 : undefined}
                      />
                      {field.name === "password" && (
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-bone-500 hover:text-bone-100"
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          aria-pressed={showPassword}
                        >
                          {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                        </button>
                      )}
                    </span>
                  </label>
                  {field.name === "password" && !isLogin && (
                    <p id="password-hint" className="mt-1.5 text-xs text-bone-500">
                      At least 6 characters.
                    </p>
                  )}
                  </div>
                ))}
              </div>

              <button type="submit" disabled={submitting} className="btn btn-primary btn-lg mt-6 w-full">
                {submitting && <Loader2 className="size-4 animate-spin" />}
                {isLogin ? "Log in" : "Sign up"}
                {!submitting && <ArrowRight className="size-4" />}
              </button>

              <p className="mt-6 text-center text-sm text-bone-500">
                {isLogin ? "Don't have an account?" : "Already have an account?"}{" "}
                <button
                  type="button"
                  onClick={() => switchTo(isLogin ? "register" : "login")}
                  className="font-medium text-bone-50 underline-offset-4 hover:underline"
                >
                  {isLogin ? "Sign up" : "Log in"}
                </button>
              </p>
            </form>
          </div>
        </div>
      </main>

      {/* Product panel */}
      <aside className="relative hidden overflow-hidden border-l border-ink-700 bg-ink-900 lg:flex lg:flex-col lg:justify-center lg:px-14">
        <div className="pointer-events-none absolute -right-32 -top-32 size-96 rounded-full bg-accent-600/15 blur-[110px]" />
        <div className="relative mx-auto w-full max-w-md">
          <div className="relative">
            <ScaledResume data={SAMPLE_RESUME} template="modernProTemplate" className="paper rounded-lg" />
            <div className="panel absolute -bottom-6 -left-8 w-48 p-4 shadow-2xl shadow-black/60">
              <p className="text-xs text-bone-500">Resume score</p>
              <p className="mt-1 text-2xl font-semibold text-bone-50">
                86<span className="text-sm font-normal text-bone-500"> / 100</span>
              </p>
              <div className="mt-2 h-1.5 rounded-full bg-ink-700">
                <div className="h-full w-[86%] rounded-full bg-accent-500" />
              </div>
            </div>
          </div>
          <ul className="mt-14 space-y-2.5">
            {HIGHLIGHTS.map((h) => (
              <li key={h} className="flex items-center gap-2.5 text-sm text-bone-300">
                <Check className="size-4 text-accent-500" /> {h}
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
};

export default Login;
