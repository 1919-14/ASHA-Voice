import type { Lang } from "../api/types";
import { LANGUAGE_LABELS } from "../lib/language";

export default function LanguageSwitch({
  lang,
  label,
  onChange,
}: {
  lang: Lang;
  label: string;
  onChange: (lang: Lang) => void;
}) {
  return (
    <div className="gatelang" role="group" aria-label={label}>
      {(["hinglish", "hi", "en"] as Lang[]).map((value) => (
        <button
          key={value}
          type="button"
          className="pill pill--outline pill--tight"
          aria-pressed={lang === value}
          lang={value === "hi" ? "hi" : undefined}
          onClick={() => onChange(value)}
        >
          {LANGUAGE_LABELS[value]}
        </button>
      ))}
    </div>
  );
}
