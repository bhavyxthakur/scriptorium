/**
 * Helpers shared by the builder's list sections (components/builder/forms/*):
 * stable entry keys, moving entries, and toasts with an action button
 * (Undo after removing an entry or applying an AI rewrite).
 *
 * Kept out of FormParts.jsx so that file only exports components (Fast Refresh).
 */
import { createElement } from "react";
import toast from "react-hot-toast";
import { newUid } from "../../configs/resume";

export { newUid };

/**
 * Key of a list entry: its client-only uid (normalizeResume and the Add
 * buttons always set one), else its server id, else the position.
 */
export const entryKey = (item, index) => item?.uid ?? item?._id ?? index;

/** Copy of `list` with the entry at `from` moved to `to` (unchanged if `to` is out of range). */
export const moveItem = (list, from, to) => {
  if (to < 0 || to >= list.length || from === to) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
};

/**
 * Toast with a button, e.g. "Role 2 removed  [Undo]". Clicking the button
 * dismisses the toast and runs `onAction`. `variant: "success"` shows a tick.
 */
export const actionToast = (message, actionLabel, onAction, { variant, ...options } = {}) => {
  const render = (t) =>
    createElement(
      "span",
      { className: "flex flex-wrap items-center gap-x-3 gap-y-1" },
      createElement("span", null, message),
      createElement(
        "button",
        {
          type: "button",
          className: "rounded font-medium text-accent-300 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-accent-500",
          onClick: () => {
            toast.dismiss(t.id);
            onAction();
          },
        },
        actionLabel,
      ),
    );
  const show = variant === "success" ? toast.success : toast;
  return show(render, { duration: 6000, ...options });
};

/**
 * Remove entry `index` from `list` via `onChange`, with an Undo toast that puts
 * it back at the same position. `onChange` must accept an updater function
 * (ResumeBuilder's section onChange does), so Undo works on the latest list.
 */
export const removeWithUndo = ({ list, index, onChange, name }) => {
  const item = list[index];
  onChange(list.filter((_, i) => i !== index));
  actionToast(`${name} removed`, "Undo", () =>
    onChange((current = []) => {
      const next = [...current];
      next.splice(Math.min(index, next.length), 0, item);
      return next;
    }),
  );
};
