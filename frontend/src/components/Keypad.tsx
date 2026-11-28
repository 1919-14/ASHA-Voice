/**
 * Large numeric keypad, the last resort for a value the voice path could not settle.
 *
 * The buffer lives in the parent so the same component serves every field; the rules
 * for what a key may add are in `lib/keypad.ts`.
 */

import { keypadKeys, parseEntry, pressKey } from "../lib/keypad";

export interface KeypadProps {
  field: string;
  value: string;
  onChange: (next: string) => void;
  onSubmit: (value: string) => void;
  submitLabel: string;
  backLabel: string;
  onBack?: () => void;
}

export default function Keypad({
  field,
  value,
  onChange,
  onSubmit,
  submitLabel,
  backLabel,
  onBack,
}: KeypadProps) {
  const keys = keypadKeys(field);
  const parsed = parseEntry(field, value);

  return (
    <div className="keypad">
      <output className="keypad__display" aria-live="polite">
        {value || "—"}
      </output>

      <div className="keypad__grid">
        {keys.map((key) => (
          <button
            key={key}
            type="button"
            className="keypad__key"
            onClick={() => onChange(pressKey(value, key, field))}
            aria-label={key === "del" ? "Delete" : key === "clear" ? "Clear" : key}
          >
            {key === "del" ? "⌫" : key === "clear" ? "C" : key}
          </button>
        ))}
      </div>

      <div className="keypad__actions">
        {onBack ? (
          <button type="button" className="pill pill--outline" onClick={onBack}>
            {backLabel}
          </button>
        ) : null}
        <button
          type="button"
          className="pill pill--solid"
          disabled={parsed === null}
          onClick={() => onSubmit(value)}
        >
          {submitLabel}
        </button>
      </div>
    </div>
  );
}
