/**
 * Shared building blocks for the builder's section forms
 * (components/builder/forms/*), so every section looks and behaves alike.
 * Non-component helpers (keys, moving, Undo toasts) live in ./listHelpers.js.
 */
import { ChevronDown, ChevronUp, Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import { useId } from "react";
import { isMonthValue } from "../../configs/resume";

// Section title + description, with an optional action (e.g. an Add or AI button) on the right.
export const SectionHeader = ({ title, description, action }) => (
  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-ink-700 pb-5">
    <div>
      <h3 className="heading text-xl">{title}</h3>
      <p className="mt-1 text-sm text-bone-500">{description}</p>
    </div>
    {action}
  </div>
);

// "Add …" button. Pass `disabled` with a `title` explaining why (e.g. a limit was reached).
export const AddButton = ({ onClick, children, disabled = false, title }) => (
  <button type="button" onClick={onClick} disabled={disabled} title={title} className="btn btn-ghost btn-sm">
    <Plus className="size-4" /> {children}
  </button>
);

// "AI Enhance" button with a spinner and "Enhancing…" label while `loading`.
export const AiButton = ({ onClick, loading, disabled, children = "AI Enhance", title }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={loading || disabled}
    title={title}
    className="btn btn-sm text-accent-300 ring-1 ring-accent-500/40 bg-accent-500/10 hover:bg-accent-500/20"
  >
    {loading ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
    {loading ? "Enhancing…" : children}
  </button>
);

// Dashed placeholder shown while a list section has no entries.
export const EmptyState = ({ icon: Icon, title, hint }) => (
  <div className="rounded-lg border border-dashed border-ink-600 py-12 text-center">
    <Icon className="mx-auto mb-3 size-10 stroke-1 text-bone-700" />
    <p className="text-sm text-bone-300">{title}</p>
    <p className="mt-1 text-xs text-bone-700">{hint}</p>
  </div>
);

const iconButton =
  "rounded p-1 text-bone-700 transition-colors enabled:hover:text-bone-100 disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-accent-500";

/**
 * Move up / Move down buttons for entry `index` of `count`; `onMove(index, to)`.
 * `name` is the entry's spoken name, e.g. "Role 2".
 */
export const MoveButtons = ({ index, count, name, onMove }) => (
  <>
    <button type="button" onClick={() => onMove(index, index - 1)} disabled={index === 0} className={iconButton} aria-label={`Move ${name} up`} title="Move up">
      <ChevronUp className="size-4" />
    </button>
    <button
      type="button"
      onClick={() => onMove(index, index + 1)}
      disabled={index >= count - 1}
      className={iconButton}
      aria-label={`Move ${name} down`}
      title="Move down"
    >
      <ChevronDown className="size-4" />
    </button>
  </>
);

// Card wrapping one entry of a list section, headed "<label> <n>" with move
// buttons (when `onMove` is given) and a remove button.
export const ItemCard = ({ index, count = 1, label, onRemove, onMove, removeDisabled = false, children }) => (
  <div className="rounded-lg border border-ink-700 bg-ink-900/60 p-4 animate-rise">
    <div className="mb-4 flex items-center justify-between">
      <p className="text-sm font-medium text-bone-100">
        {label} {index + 1}
      </p>
      <div className="flex items-center gap-0.5">
        {onMove && count > 1 && <MoveButtons index={index} count={count} name={`${label} ${index + 1}`} onMove={onMove} />}
        <button
          type="button"
          onClick={onRemove}
          disabled={removeDisabled}
          className="rounded p-1 text-bone-700 transition-colors enabled:hover:text-accent-300 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-accent-500"
          aria-label={`Remove ${label} ${index + 1}`}
          title="Remove"
        >
          <Trash2 className="size-4" />
        </button>
      </div>
    </div>
    <div className="space-y-3">{children}</div>
  </div>
);

// Labelled wrapper around a single input.
export const Field = ({ label, children, className = "" }) => (
  <label className={`block ${className}`}>
    {label && <span className="label">{label}</span>}
    {children}
  </label>
);

/**
 * Month field ("YYYY-MM"). Browsers without a month picker show a text box,
 * so it has a YYYY-MM placeholder, and a value that is not a month (e.g. an
 * imported "2020") is explained below the input instead of looking empty.
 */
export const MonthField = ({ label, value, onChange, disabled = false, describedBy }) => {
  const hintId = useId();
  const text = value || "";
  const freeText = text && !isMonthValue(text) && !disabled;
  const describers = [freeText && hintId, describedBy].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <label className="block">
        <span className="label">{label}</span>
        <input
          type="month"
          className="field"
          placeholder="YYYY-MM"
          value={text}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby={describers}
        />
      </label>
      {freeText && (
        <p id={hintId} className="mt-1 text-xs text-bone-500">
          Not a YYYY-MM month — shown on the resume as “{text}”.
        </p>
      )}
    </div>
  );
};
