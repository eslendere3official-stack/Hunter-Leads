import { useEffect, useRef, useState, type ReactNode } from 'react';

interface PopoverProps {
  className: string;
  buttonClassName: string;
  label: ReactNode;
  ariaLabel?: string;
  children: (close: () => void) => ReactNode;
}

/** Botón que abre un cuadro flotante; se cierra con Escape o al pulsar fuera. */
export function Popover({ className, buttonClassName, label, ariaLabel, children }: PopoverProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  return (
    <div className={className} ref={root}>
      <button
        aria-expanded={open}
        aria-label={ariaLabel}
        className={buttonClassName}
        onClick={() => setOpen((current) => !current)}
        type="button"
      >
        {label}
      </button>
      {open ? <div className="pop">{children(() => setOpen(false))}</div> : null}
    </div>
  );
}
