/**
 * "Discard unsaved changes?" confirmation, built on Modal.
 *
 * Shown by ResumeBuilder and the Enhancer when a React Router `useBlocker`
 * holds back an in-app navigation (and by the Enhancer before a re-analysis
 * would wipe pending decisions). "Stay" — as well as Escape, × and a backdrop
 * click — calls onStay; "Discard changes" calls onDiscard. Labels and copy
 * can be overridden for other "this will throw away your edits" moments.
 */
import Modal from "./Modal";

const DiscardChangesModal = ({
  title = "Discard unsaved changes?",
  message = "You have changes that haven't been saved yet. If you leave now, they will be lost.",
  stayLabel = "Stay",
  discardLabel = "Discard changes",
  onStay,
  onDiscard,
}) => (
  <Modal title={title} onClose={onStay}>
    <p className="text-sm leading-relaxed text-bone-300">{message}</p>
    <div className="mt-6 flex flex-wrap justify-end gap-3">
      {/* Focus the safe choice, so an accidental Enter keeps the edits. */}
      <button onClick={onStay} className="btn btn-ghost" autoFocus>
        {stayLabel}
      </button>
      <button onClick={onDiscard} className="btn btn-danger">
        {discardLabel}
      </button>
    </div>
  </Modal>
);

export default DiscardChangesModal;
