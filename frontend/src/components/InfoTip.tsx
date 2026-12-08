import { useId, useState } from "react";

export interface InfoTipProps {
  /** Accessible name for the small “i” control. */
  label: string;
  /** Short explanation, shown on hover, focus and tap. */
  text: string;
}

/**
 * A small explanation control for the two tracker dates. Hover is an enhancement:
 * focus and tap also open it, so it works on a phone and with a keyboard.
 */
export default function InfoTip({ label, text }: InfoTipProps) {
  const id = useId();
  const [open, setOpen] = useState(false);

  return (
    <span className="infotip">
      <button
        type="button"
        className="infotip__button"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onClick={() => setOpen((value) => !value)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onBlur={() => setOpen(false)}
      >
        i
      </button>
      {open ? (
        <span className="infotip__bubble" id={id} role="tooltip">
          {text}
        </span>
      ) : null}
    </span>
  );
}
