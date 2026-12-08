import { useState } from "react";

import type { Lang, LocalLocation } from "../api/types";
import {
  accuracyLabel,
  LocationError,
  mapsUrl,
  requestCurrentLocation,
} from "../lib/location";

export interface LocationCheckProps {
  location: LocalLocation | null;
  lang: Lang;
  onChange: (location: LocalLocation | null) => void;
}

const WORDS: Record<
  Lang,
  {
    use: string;
    help: string;
    map: string;
    local: string;
    captured: string;
    denied: string;
    unsupported: string;
    failed: string;
  }
> = {
  hinglish: {
    use: "Mere phone ki current location use karein",
    help: "Ye is visit ka exact map point hai. Gaon/naam matching ke liye waisa hi rahega. Location sirf is phone par save hoti hai; kisi aur jagah nahi jati.",
    map: "Google Maps mein kholein",
    local: "Local only",
    captured: "Capture",
    denied: "Location permission band hai. Browser settings mein allow karein, ya bina location aage badhein.",
    unsupported: "Is browser mein location support nahi hai. Bina location aage badhein.",
    failed: "Location nahi mili. Dobara tick karein, ya bina location aage badhein.",
  },
  en: {
    use: "Use my phone's current location",
    help: "This is the exact map point for this visit. Village and name stay for patient matching. The location is saved on this phone only and never sent anywhere else.",
    map: "Open in Google Maps",
    local: "Local only",
    captured: "Captured",
    denied: "Location permission is off. Allow it in browser settings, or continue without location.",
    unsupported: "This browser has no location support. Continue without location.",
    failed: "Location was not available. Tick again, or continue without location.",
  },
  hi: {
    use: "मेरे फ़ोन की मौजूदा जगह इस्तेमाल करें",
    help: "यह इस विज़िट का सटीक मैप पॉइंट है। गाँव और नाम मरीज़ की पहचान के लिए वैसे ही रहेंगे। लोकेशन सिर्फ़ इस फ़ोन पर सेव होगी; कहीं और नहीं जाएगी।",
    map: "Google Maps में खोलें",
    local: "सिर्फ़ फ़ोन पर",
    captured: "कैप्चर",
    denied: "लोकेशन की अनुमति बंद है। ब्राउज़र सेटिंग में allow करें, या बिना लोकेशन आगे बढ़ें।",
    unsupported: "इस ब्राउज़र में लोकेशन सुविधा नहीं है। बिना लोकेशन आगे बढ़ें।",
    failed: "लोकेशन नहीं मिली। दोबारा टिक करें, या बिना लोकेशन आगे बढ़ें।",
  },
};

/** Checkbox used on the automatic review screen and the full form. */
export default function LocationCheck({ location, lang, onChange }: LocationCheckProps) {
  const words = WORDS[lang];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (checked: boolean) => {
    if (!checked) {
      setError(null);
      onChange(null);
      return;
    }
    setBusy(true);
    setError(null);
    requestCurrentLocation()
      .then(onChange)
      .catch((failure: unknown) => {
        const reason = failure instanceof LocationError ? failure.reason : "unavailable";
        setError(
          reason === "denied"
            ? words.denied
            : reason === "unsupported"
              ? words.unsupported
              : words.failed,
        );
      })
      .finally(() => setBusy(false));
  };

  return (
    <section className="locationcheck" aria-label={words.use}>
      <label className="locationcheck__toggle">
        <input
          type="checkbox"
          checked={location !== null}
          disabled={busy}
          onChange={(event) => toggle(event.target.checked)}
        />
        <span>{words.use}</span>
        <span className="locationcheck__local">{words.local}</span>
      </label>
      <p className="locationcheck__help">{words.help}</p>

      {location ? (
        <div className="locationcheck__result">
          <p className="locationcheck__coords">
            {location.lat.toFixed(5)}, {location.lng.toFixed(5)} ·{" "}
            {accuracyLabel(location)}
          </p>
          <p className="locationcheck__time">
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
        </div>
      ) : null}

      {busy ? (
        <p className="locationcheck__help" role="status">
          …
        </p>
      ) : null}
      {error ? (
        <p className="alert alert--quiet" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
