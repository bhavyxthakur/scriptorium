/**
 * Account settings (/app/settings, linked from the avatar in the Navbar).
 *
 *   Profile          change the display name          PUT    /api/users/me
 *   Password         change it; other devices are     PUT    /api/users/password
 *                    signed out, this one gets a fresh token
 *   Delete account   removes the user, their resumes  DELETE /api/users/me
 *                    and folders after a password check
 */
import { ArrowLeft, Eye, EyeOff, Loader2, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import api, { errorMessage } from "../configs/api";
import { login, updateUser } from "../app/features/authSlice";
import useTitle from "../lib/useTitle";

// Password input with a show/hide toggle.
const PasswordField = ({ label, value, onChange, autoComplete, hint, minLength }) => {
  const [show, setShow] = useState(false);
  const hintId = useId();
  return (
    <div>
    <label className="block">
      <span className="label">{label}</span>
      <span className="relative block">
        <input
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="field py-2.5 pr-10"
          autoComplete={autoComplete}
          minLength={minLength}
          maxLength={72}
          aria-describedby={hint ? hintId : undefined}
          required
        />
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-bone-500 hover:text-bone-100"
          aria-label={show ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={show}
        >
          {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </span>
    </label>
    {/* Outside the <label> so the hint isn't part of the field's name. */}
    {hint && (
      <p id={hintId} className="mt-1.5 text-xs text-bone-500">
        {hint}
      </p>
    )}
    </div>
  );
};

const Section = ({ title, description, children, danger }) => (
  <section className={`panel p-6 sm:p-7 ${danger ? "border-accent-700/60" : ""}`}>
    <h2 className={`heading text-lg ${danger ? "text-accent-300" : ""}`}>{title}</h2>
    <p className="mt-1 text-sm text-bone-500">{description}</p>
    <div className="mt-6">{children}</div>
  </section>
);

const SubmitButton = ({ busy, disabled, children, className = "btn-primary" }) => (
  <button type="submit" disabled={busy || disabled} className={`btn ${className}`}>
    {busy && <Loader2 className="size-4 animate-spin" />}
    {children}
  </button>
);

const ProfileForm = ({ user }) => {
  const dispatch = useDispatch();
  const [name, setName] = useState(user.name || "");
  const [busy, setBusy] = useState(false);
  const unchanged = name.trim() === (user.name || "") || !name.trim();

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.put("/api/users/me", { name: name.trim() });
      dispatch(updateUser(data.user));
      setName(data.user.name);
      toast.success("Profile updated");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block">
        <span className="label">Full name</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="field py-2.5"
          autoComplete="name"
          maxLength={80}
          required
        />
      </label>
      <label className="block">
        <span className="label">Email</span>
        <input
          value={user.email || ""}
          className="field py-2.5 opacity-70"
          readOnly
          aria-readonly="true"
          aria-describedby="email-hint"
        />
      </label>
      <p id="email-hint" className="-mt-2 text-xs text-bone-500">
        Your email is used to log in and can't be changed.
      </p>
      <SubmitButton busy={busy} disabled={unchanged}>
        Save changes
      </SubmitButton>
    </form>
  );
};

const PasswordForm = ({ user }) => {
  const dispatch = useDispatch();
  const [form, setForm] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [busy, setBusy] = useState(false);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const mismatch = form.confirm && form.newPassword !== form.confirm;

  const submit = async (e) => {
    e.preventDefault();
    if (form.newPassword !== form.confirm) return toast.error("The new passwords don't match");
    setBusy(true);
    try {
      const { data } = await api.put("/api/users/password", {
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      });
      // The old token is now invalid everywhere; keep this browser signed in.
      if (data.token) {
        localStorage.setItem("token", data.token);
        dispatch(login({ token: data.token, user }));
      }
      setForm({ currentPassword: "", newPassword: "", confirm: "" });
      toast.success("Password changed. Other devices have been signed out.");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <PasswordField
        label="Current password"
        value={form.currentPassword}
        onChange={set("currentPassword")}
        autoComplete="current-password"
      />
      <PasswordField
        label="New password"
        value={form.newPassword}
        onChange={set("newPassword")}
        autoComplete="new-password"
        minLength={6}
        hint="At least 6 characters."
      />
      <PasswordField
        label="Confirm new password"
        value={form.confirm}
        onChange={set("confirm")}
        autoComplete="new-password"
        minLength={6}
        hint={mismatch ? "The passwords don't match yet." : undefined}
      />
      <SubmitButton busy={busy} disabled={mismatch}>
        Change password
      </SubmitButton>
    </form>
  );
};

const DeleteForm = () => {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [busy, setBusy] = useState(false);
  const ready = confirmText.trim().toUpperCase() === "DELETE" && password;

  const submit = async (e) => {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    try {
      await api.delete("/api/users/me", { data: { password } });
      toast.success("Your account has been deleted");
      navigate("/", { state: { logout: true } });
    } catch (error) {
      toast.error(errorMessage(error));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <PasswordField label="Password" value={password} onChange={setPassword} autoComplete="current-password" />
      <label className="block">
        <span className="label">
          Type <span className="font-semibold text-bone-100">DELETE</span> to confirm
        </span>
        <input
          value={confirmText}
          onChange={(e) => setConfirmText(e.target.value)}
          className="field py-2.5"
          autoComplete="off"
          spellCheck={false}
        />
      </label>
      <SubmitButton busy={busy} disabled={!ready} className="btn-danger">
        <Trash2 className="size-4" /> Delete my account
      </SubmitButton>
    </form>
  );
};

const Settings = () => {
  const { user } = useSelector((state) => state.auth);
  useTitle("Account settings");

  return (
    <main className="mx-auto max-w-2xl px-5 py-10 md:px-8">
      <Link to="/app" className="inline-flex items-center gap-1.5 text-sm text-bone-500 hover:text-bone-100">
        <ArrowLeft className="size-4" /> Back to workspace
      </Link>
      <p className="eyebrow mt-8">Account</p>
      <h1 className="heading mt-2 text-3xl">Settings</h1>

      <div className="mt-8 space-y-6">
        <Section title="Profile" description="Your name as it appears in Scriptorium.">
          <ProfileForm user={user} />
        </Section>
        <Section
          title="Password"
          description="Changing your password signs you out on every other device."
        >
          <PasswordForm user={user} />
        </Section>
        <Section
          danger
          title="Delete account"
          description="Permanently deletes your account, every resume and every folder. This can't be undone."
        >
          <DeleteForm />
        </Section>
      </div>
    </main>
  );
};

export default Settings;
