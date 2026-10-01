/**
 * Centred dialog with a dimmed backdrop, title, optional eyebrow and close
 * button. Closes on Escape, on the × button, or on a mousedown on the
 * backdrop — mousedown rather than click, so a text selection dragged out of
 * the dialog doesn't close it. Base for every dialog in workspace/WorkspaceModals.
 */
import { XIcon } from "lucide-react";
import { useEffect } from "react";

const Modal = ({ title, eyebrow, onClose, children, width = "max-w-md" }) => {
  // Pass a stable onClose (e.g. useCallback) to avoid re-binding this listener every render.
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
        className={`panel panel-accent animate-rise relative w-full ${width} p-6`}
      >
        {eyebrow && <p className="eyebrow mb-1">{eyebrow}</p>}
        <h2 className="heading text-xl mb-5">{title}</h2>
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
