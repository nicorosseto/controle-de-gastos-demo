import { X } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { animateComposer } from "./entry-composer-motion.js";

function wrapTab(event) {
  if (event.key !== "Tab") return;
  const controls = [...event.currentTarget.querySelectorAll(
    'button, input:not([type="hidden"]), select, textarea, a[href], summary, [tabindex="0"]',
  )].filter((element) => !element.matches(":disabled, [tabindex='-1']") && element.getClientRects().length);
  const first = controls[0];
  const last = controls.at(-1);
  const boundary = event.shiftKey ? first : last;
  if (boundary && document.activeElement === boundary) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  }
}

export default function EntryComposer({ originId, title, children, onClose }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    const animation = animateComposer(dialog, document.getElementById(originId));
    return () => {
      animation?.cancel();
      dialog.close();
    };
  }, [originId]);

  function requestClose() {
    if (!ref.current.querySelector("[aria-busy=true]")) onClose?.();
  }

  return (
    <dialog
      ref={ref}
      id="entry-composer"
      className="entry-composer"
      aria-labelledby="entry-composer-title"
      onKeyDown={wrapTab}
      onCancel={(event) => {
        event.preventDefault();
        if (onClose) requestClose();
        else event.currentTarget.querySelector("[data-cancel-entry]")?.click();
      }}
    >
      <div className="dialog-heading">
        <h3 id="entry-composer-title">{title}</h3>
        {onClose && <button type="button" className="icon-button" aria-label="Fechar painel" onClick={requestClose}>
          <X size={20} aria-hidden="true" />
        </button>}
      </div>
      {children}
    </dialog>
  );
}
