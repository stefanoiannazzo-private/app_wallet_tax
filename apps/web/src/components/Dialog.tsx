import { useEffect, useRef, type ReactNode } from 'react';

/** Finestra modale accessibile basata su <dialog>. */
export function Dialog({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal?.();
    if (!open && d.open) d.close?.();
  }, [open]);
  return (
    <dialog ref={ref} className="dialog" onClose={onClose} onCancel={onClose} aria-label={title}>
      {open ? (
        <>
          <header className="card-header">
            <h2>{title}</h2>
            <button
              type="button"
              className="btn btn-ghost btn-small"
              onClick={onClose}
              aria-label="Chiudi"
            >
              ✕
            </button>
          </header>
          {children}
        </>
      ) : null}
    </dialog>
  );
}
