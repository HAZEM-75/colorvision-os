/** Modal dialog on the native <dialog> element (focus trap and Esc for free). Props: open, onClose, title, children, footer?. */
import { useEffect, useRef, type ReactNode } from 'react';

export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      className="m-auto w-[calc(100%-1.5rem)] max-w-lg rounded-card border border-line bg-surface p-0 text-ink backdrop:bg-black/40"
    >
      {open && (
        <div className="max-h-[90vh] overflow-y-auto p-5">
          <h2 className="mb-3 text-lg font-bold">{title}</h2>
          {children}
          {footer && (
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              {footer}
            </div>
          )}
        </div>
      )}
    </dialog>
  );
}
