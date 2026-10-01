/**
 * Shared building blocks for the builder's section forms
 * (components/builder/forms/*), so every section looks and behaves alike.
 */
import { Loader2, Plus, Sparkles, Trash2 } from "lucide-react";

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

export const AddButton = ({ onClick, children }) => (
  <button onClick={onClick} className="btn btn-ghost btn-sm">
    <Plus className="size-4" /> {children}
  </button>
);

// "AI Enhance" button with a spinner and "Enhancing…" label while `loading`.
export const AiButton =({ onClick, loading, disabled, children = "AI Enhance", title }) => (
  <button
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
export const EmptyState =({ icon: Icon, title, hint }) => (
  <div className="rounded-lg border border-dashed border-ink-600 py-12 text-center">
    <Icon className="mx-auto mb-3 size-10 stroke-1 text-bone-700" />
    <p className="text-sm text-bone-300">{title}</p>
    <p className="mt-1 text-xs text-bone-700">{hint}</p>
  </div>
);

// Card wrapping one entry of a list section, headed "<label> <n>" with a remove
// button (`removeDisabled` locks it, e.g. while an AI request targets the entry).
export const ItemCard =({ index, label, onRemove, removeDisabled = false, children }) => (
  <div className="rounded-lg border border-ink-700 bg-ink-900/60 p-4 animate-rise">
    <div className="mb-4 flex items-center justify-between">
      <p className="text-sm font-medium text-bone-100">
        {label} {index + 1}
      </p>
      <button
        onClick={onRemove}
        disabled={removeDisabled}
        className="rounded p-1 text-bone-700 transition-colors enabled:hover:text-accent-300 disabled:opacity-40"
        aria-label={`Remove ${label}`}
      >
        <Trash2 className="size-4" />
      </button>
    </div>
    <div className="space-y-3">{children}</div>
  </div>
);

// Labelled wrapper around a single input.
export const Field =({ label, children, className = "" }) => (
  <label className={`block ${className}`}>
    {label && <span className="label">{label}</span>}
    {children}
  </label>
);
