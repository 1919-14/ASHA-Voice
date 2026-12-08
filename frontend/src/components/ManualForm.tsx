import { useId, useState, type FormEvent } from "react";

import type { Lang } from "../api/types";
import type { Copy } from "../i18n";
import {
  parseManualDraft,
  type ManualDraft,
  type ManualEntry,
  type ManualField,
} from "../lib/manualForm";

export interface ManualFormProps {
  fields: ManualField[];
  initial: ManualDraft;
  lang: Lang;
  copy: Copy;
  onApply: (entries: ManualEntry[]) => void;
  onClose: () => void;
}

function label(field: ManualField, lang: Lang): string {
  return lang === "en" ? field.labelEn : field.labelHinglish;
}

function hint(field: ManualField, lang: Lang): string {
  return (lang === "en" ? field.hintEn : field.hintHinglish) ?? "";
}

/**
 * A plain form for a noisy room or a failed microphone. It never submits a visit:
 * it only writes the fields back to Review, where the normal verification runs.
 */
export default function ManualForm({
  fields,
  initial,
  lang,
  copy,
  onApply,
  onClose,
}: ManualFormProps) {
  const prefix = useId();
  const [text, setText] = useState<Record<string, string>>(initial.text);
  const [selected, setSelected] = useState<Record<string, string[]>>(initial.selected);
  const [errors, setErrors] = useState<string[]>([]);

  const setValue = (name: string, value: string) => {
    setText((current) => ({ ...current, [name]: value }));
    setErrors((current) => current.filter((entry) => entry !== name));
  };

  const toggle = (name: string, value: string) => {
    setSelected((current) => {
      const values = current[name] ?? [];
      return {
        ...current,
        [name]: values.includes(value)
          ? values.filter((entry) => entry !== value)
          : [...values, value],
      };
    });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const result = parseManualDraft(fields, { text, selected }, lang);
    if (result.errors.length > 0) {
      setErrors(result.errors);
      return;
    }
    onApply(result.entries);
  };

  return (
    <div className="screen screen--manual">
      <header className="screen__head">
        <h1 className="screen__title">{copy.manualFormTitle}</h1>
        <p className="screen__hint">{copy.manualFormHint}</p>
      </header>

      <form className="manualform" onSubmit={submit} noValidate>
        <div className="manualform__grid">
          {fields.map((field) => {
            const fieldLabel = label(field, lang);
            const inputId = `${prefix}-${field.name}`;
            const invalid = errors.includes(field.name);
            return (
              <div
                key={field.name}
                className={`manualform__field${invalid ? " manualform__field--invalid" : ""}`}
              >
                <label className="manualform__label" htmlFor={inputId}>
                  {fieldLabel}
                </label>

                {field.type === "select" ? (
                  <select
                    id={inputId}
                    className="typing__input"
                    value={text[field.name] ?? ""}
                    onChange={(event) => setValue(field.name, event.target.value)}
                  >
                    <option value="">{copy.manualFormBlank}</option>
                    {field.options?.map((option) => (
                      <option key={option.value} value={option.value}>
                        {lang === "en" ? option.labelEn : option.labelHinglish}
                      </option>
                    ))}
                  </select>
                ) : field.type === "multiselect" ? (
                  <div
                    id={inputId}
                    className="manualform__checks"
                    role="group"
                    aria-label={fieldLabel}
                  >
                    {field.options?.map((option) => (
                      <label key={option.value} className="manualform__check">
                        <input
                          type="checkbox"
                          checked={(selected[field.name] ?? []).includes(option.value)}
                          onChange={() => toggle(field.name, option.value)}
                        />
                        <span>{lang === "en" ? option.labelEn : option.labelHinglish}</span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <input
                    id={inputId}
                    className="typing__input"
                    type={field.type === "date" ? "date" : "text"}
                    inputMode={
                      field.type === "number"
                        ? "decimal"
                        : field.type === "bp"
                          ? "numeric"
                          : undefined
                    }
                    value={text[field.name] ?? ""}
                    placeholder={hint(field, lang) || undefined}
                    onChange={(event) => setValue(field.name, event.target.value)}
                  />
                )}

                {hint(field, lang) && field.type !== "text" ? (
                  <span className="manualform__hint">{hint(field, lang)}</span>
                ) : null}
                {invalid ? (
                  <span className="manualform__error" role="alert">
                    {copy.manualFormInvalid}
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>

        {errors.length > 0 ? (
          <p className="alert alert--quiet" role="alert">
            {copy.manualFormError}
          </p>
        ) : null}

        <div className="screen__actions">
          <button type="submit" className="pill pill--solid">
            {copy.manualFormApply}
          </button>
          <button type="button" className="pill pill--outline" onClick={onClose}>
            {copy.manualFormClose}
          </button>
        </div>
      </form>
    </div>
  );
}
