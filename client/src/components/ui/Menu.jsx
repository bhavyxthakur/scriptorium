/**
 * "More actions" (⋯) dropdown menu.
 *
 * items: [{ label, icon, onClick, danger?, hidden? }] — `hidden` items are
 * skipped, `danger` items are styled red; `label` must be unique (used as key).
 * Used for the per-resume menus on workspace cards and rows (ResumeItems).
 */
import { MoreHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const Menu = ({ items, align = "right", buttonClassName = "" }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const buttonRef = useRef(null);

  // While open, any mousedown outside the menu closes it.
  useEffect(() => {
    if (!open) return;
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    // Escape closes the menu and puts focus back on its button.
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    // stopPropagation: the menu sits inside clickable cards/rows, whose own
    // click would otherwise open the builder.
    <div ref={ref} className="relative" onClick={(e) => e.stopPropagation()}>
      <button
        ref={buttonRef}
        onClick={() => setOpen((o) => !o)}
        className={`rounded-md p-1.5 text-bone-300 hover:bg-ink-700 hover:text-silver-300 transition-colors ${buttonClassName}`}
        aria-label="More actions"
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <MoreHorizontal className="size-4" />
      </button>

      {open && (
        <div
          role="menu"
          className={`panel absolute z-30 mt-1 w-52 py-1.5 text-sm ${
            align === "right" ? "right-0" : "left-0"
          }`}
        >
          {items
            .filter((item) => !item.hidden)
            .map(({ label, icon: Icon, onClick, danger }) => (
              <button
                key={label}
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onClick();
                }}
                className={`flex w-full items-center gap-2.5 px-3 py-2 text-left transition-colors ${
                  danger
                    ? "text-accent-300 hover:bg-accent-900/60"
                    : "text-bone-300 hover:bg-ink-700 hover:text-silver-200"
                }`}
              >
                {Icon && <Icon className="size-4 opacity-80" />}
                {label}
              </button>
            ))}
        </div>
      )}
    </div>
  );
};

export default Menu;
