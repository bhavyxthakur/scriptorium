/**
 * Centred dialog with a dimmed backdrop, title, optional eyebrow and close
 * button. Closes on Escape, on the × button, or on a mousedown on the
 * backdrop — mousedown rather than click, so a text selection dragged out of
 * the dialog doesn't close it. Base for every dialog in workspace/WorkspaceModals.
 *
 * Accessibility: focus moves into the dialog when it opens (to an element with
 * autoFocus, else the first control), Tab / Shift+Tab stay inside it, the page
 * behind doesn't scroll, and focus returns to whatever opened it on close.
 */
import { XIcon } from "lucide-react";
import { useEffect, useRef } from "react";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const Modal = ({ title, eyebrow, onClose, children, width = "max-w-md" }) => {
  const dialogRef = useRef(null);
  // Captured during the first render, before an autoFocus child takes focus.
  const openerRef = useRef(document.activeElement);

  // Pass a stable onClose (e.g. useCallback) to avoid re-binding this listener every render.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") return onClose();
      if (e.key !== "Tab" || !dialogRef.current) return;
      const items = [...dialogRef.current.querySelectorAll(FOCUSABLE)];
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // On open: remember the trigger, lock page scroll, move focus inside.
  useEffect(() => {
    const opener = openerRef.current;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    const dialog = dialogRef.current;
    if (dialog && !dialog.contains(document.activeElement)) {
      // Skip the × button so the first real control gets focus.
      const target = [...dialog.querySelectorAll(FOCUSABLE)].find((el) => el.getAttribute("aria-label") !== "Close");
      (target || dialog).focus();
    }
    return () => {
      document.body.style.overflow = overflow;
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onMouseDown={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onMouseDown={(e) => e.stopPropagation()}
        className={`panel panel-accent animate-rise relative max-h-[calc(100vh-2rem)] w-full overflow-y-auto ${width} p-6 outline-none`}
      >
        {eyebrow && <p className="eyebrow mb-1">{eyebrow}</p>}
        <h2 className="heading mb-5 pr-8 text-xl">{title}</h2>
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded p-1 text-bone-500 hover:text-silver-300 transition-colors"
          aria-label="Close"
        >
          <XIcon className="size-5" />
        </button>
        {children}
      </div>
    </div>
  );
};

export default Modal;
