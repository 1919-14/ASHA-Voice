import { useId, useState, type FormEvent } from "react";

import type { Lang, LocalLocation } from "../api/types";
import type { Copy } from "../i18n";
import {
  accuracyLabel,
  LocationError,
  mapsUrl,
  requestCurrentLocation,
} from "../lib/location";
import {
  parseManualDraft,
  type ManualDraft,
  type ManualEntry,
  type ManualField,
} from "../lib/manualForm";

export interface ManualFormProps {
  fields: ManualField[];
  initial: ManualDraft;
  initialLocation?: LocalLocation | null;
  lang: Lang;
  copy: Copy;
  onApply: (entries: ManualEntry[], location: LocalLocation | null) => void;
  onClose: () => void;
}

const LOCATION_WORDS: Record<
  Lang,
  {
    title: string;
    help: string;
    use: string;
    update: string;
    clear: string;
    map: string;
    captured: string;
    denied: string;
    unsupported: string;
    failed: string;
  }
> = {
  hinglish: {
    title: "Ghar ka location",
    help: "Sirf is phone par save hoga. Ye button dabane par phone ka current location lega; patient ke ghar ka pakka pata nahi.",
    use: "Use my current location",
    update: "Location dobara lein",
    clear: "Location hatao",
    map: "Google Maps mein kholein",
    captured: "Location capture",
    denied: "Location permission band hai. Browser settings mein allow karein, ya pata khud likhein.",
    unsupported: "Is browser mein location support nahi hai. Pata khud likhein.",
    failed: "Location nahi mili. Dobara try karein, ya pata khud likhein.",
  },
  en: {
    title: "House location",
    help: "Saved on this phone only. This takes the phone's position when you tap, not a verified patient address.",
    use: "Use my current location",
    update: "Update location",
    clear: "Clear location",
    map: "Open in Google Maps",
    captured: "Captured",
    denied: "Location permission is off. Allow it in browser settings, or type the address.",
    unsupported: "This browser has no location support. Type the address instead.",
    failed: "Location was not available. Try again, or type the address.",
  },
  hi: {
    title: "घर का लोकेशन",
    help: "सिर्फ़ इस फ़ोन पर सेव होगा। बटन दबाने पर फ़ोन की मौजूदा जगह लेगा; मरीज़ के घर का पक्का पता नहीं।",
    use: "मेरी मौजूदा जगह लें",
    update: "लोकेशन फिर लें",
    clear: "लोकेशन हटाएँ",
    map: "Google Maps में खोलें",
    captured: "लोकेशन कैप्चर",
    denied: "लोकेशन की अनुमति बंद है। ब्राउज़र सेटिंग में allow करें, या पता खुद लिखें।",
    unsupported: "इस ब्राउज़र में लोकेशन सुविधा नहीं है। पता खुद लिखें।",
    failed: "लोकेशन नहीं मिली। दोबारा कोशिश करें, या पता खुद लिखें।",
  },
};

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
  initialLocation = null,
  lang,
  copy,
  onApply,
  onClose,
}: ManualFormProps) {
  const prefix = useId();
  const words = LOCATION_WORDS[lang];
  const [text, setText] = useState<Record<string, string>>(initial.text);
  const [selected, setSelected] = useState<Record<string, string[]>>(initial.selected);
  const [errors, setErrors] = useState<string[]>([]);
  const [location, setLocation] = useState<LocalLocation | null>(initialLocation);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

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

  const capture = () => {
    setLocating(true);
    setLocationError(null);
    requestCurrentLocation()
      .then(setLocation)
      .catch((error: unknown) => {
        const reason = error instanceof LocationError ? error.reason : "unavailable";
        setLocationError(
          reason === "denied"
            ? words.denied
            : reason === "unsupported"
              ? words.unsupported
              : words.failed,
        );
      })
      .finally(() => setLocating(false));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const result = parseManualDraft(fields, { text, selected }, lang);
    if (result.errors.length > 0) {
      setErrors(result.errors);
      return;
    }
    onApply(result.entries, location);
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

        <section className="locationcard" aria-label={words.title}>
          <div className="locationcard__head">
            <h2 className="locationcard__title">{words.title}</h2>
            <span className="locationcard__local">Local only</span>
          </div>
          <p className="locationcard__help">{words.help}</p>

          {location ? (
            <div className="locationcard__result">
              <p className="locationcard__coords">
                {location.lat.toFixed(5)}, {location.lng.toFixed(5)} ·{" "}
                {accuracyLabel(location)}
              </p>
              <p className="locationcard__time">
                {words.captured}: {new Date(location.captured_at).toLocaleString()}
              </p>
              <a
                className="pill pill--outline pill--tight"
                href={mapsUrl(location)}
                target="_blank"
                rel="noopener noreferrer"
              >
                {words.map} ↗
              </a>
              <button
                type="button"
                className="linkbtn"
                onClick={() => setLocation(null)}
              >
                {words.clear}
              </button>
            </div>
          ) : null}

          <button
            type="button"
            className="pill pill--solid locationcard__use"
            onClick={capture}
            disabled={locating}
          >
            {locating ? "…" : location ? words.update : words.use}
          </button>
          {locationError ? (
            <p className="alert alert--quiet" role="alert">
              {locationError}
            </p>
          ) : null}
        </section>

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
