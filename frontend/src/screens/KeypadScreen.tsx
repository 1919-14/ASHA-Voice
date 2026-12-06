import { useState } from "react";

import Keypad from "../components/Keypad";
import { fieldLabel, type Copy } from "../i18n";
import { parseEntry } from "../lib/keypad";
import { currentReadback, type VisitState } from "../state/visitMachine";

export interface KeypadScreenProps {
  state: VisitState;
  copy: Copy;
  onSubmit: (field: string, value: unknown, display: string) => void;
  onBack: () => void;
  onCancel: () => void;
}

export default function KeypadScreen({ state, copy, onSubmit, onBack, onCancel }: KeypadScreenProps) {
  const field = state.keypadField ?? currentReadback(state)?.field ?? "bp";
  const labelled = state.fields.find((entry) => entry.field.name === field)?.field;
  const [raw, setRaw] = useState("");

  return (
    <div className="screen screen--keypad">
      <header className="screen__head">
        <h1 className="screen__title">{copy.keypadTitle}</h1>
        <p className="screen__hint">
          {fieldLabel(labelled ?? field, state.lang)} · {copy.keypadHint}
        </p>
      </header>

      {state.mode === "ask-correct" ? (
        <p className="alert alert--quiet" role="alert">
          {copy.askCorrect}
        </p>
      ) : null}

      <Keypad
        field={field}
        value={raw}
        onChange={setRaw}
        onSubmit={() => {
          const entry = parseEntry(field, raw);
          if (entry) onSubmit(field, entry.value, entry.display);
        }}
        submitLabel={copy.submit}
        backLabel={copy.back}
        onBack={onBack}
      />

      <button type="button" className="linkbtn" onClick={onCancel}>
        {copy.cancel}
      </button>
    </div>
  );
}
