/**
 * Full-screen loading spinner with a label (an ellipsis is appended).
 * Used by AppLayout while the session is checked, and by the Workspace,
 * ResumeBuilder, Enhancer and PublicResume pages while their data loads.
 */
const Loader = ({ label = "Loading" }) => {
  return (
    <div className="flex h-screen flex-col items-center justify-center gap-4">
      <div className="size-8 rounded-full border-2 border-ink-600 border-t-accent-500 animate-spin" />
      <p className="text-sm text-bone-500">{label}…</p>
    </div>
  );
};

export default Loader;
