/**
 * One number a stuck worker can dial.
 *
 * Deliberately not a medical channel: the card says so, and points danger signs
 * at 108 instead. The number is shown as text as well, so it can be dialled from
 * another phone or written down.
 */

import type { Lang } from "../api/types";

export const SUPPORT_NUMBER = "8962211661";

const WORDS: Record<Lang, { title: string; hint: string; call: string; notMedical: string }> = {
  hinglish: {
    title: "Customer support",
    hint: "Login, awaaz ya sync mein dikkat ho to call karein. Phone par seedha baat hoti hai.",
    call: "Call karein",
    notMedical:
      "Yeh medical salah ke liye nahi hai. Danger sign ho to 108 par call karein, ya nazdiki PHC jayein.",
  },
  en: {
    title: "Customer support",
    hint: "Call us if sign-in, voice or sync is not working. You reach a person, not a menu.",
    call: "Call support",
    notMedical:
      "This is not medical advice. For a danger sign, call 108 or go to the nearest PHC.",
  },
  hi: {
    title: "कस्टमर सपोर्ट",
    hint: "लॉगिन, आवाज़ या सिंक में दिक्कत हो तो कॉल करें। फ़ोन पर सीधे बात होती है।",
    call: "कॉल करें",
    notMedical:
      "यह मेडिकल सलाह के लिए नहीं है। खतरे का संकेत हो तो 108 पर कॉल करें, या नज़दीकी PHC जाएँ।",
  },
};

export default function SupportCall({ lang }: { lang: Lang }) {
  const words = WORDS[lang];

  return (
    <section className="support card" aria-labelledby="support-title">
      <h2 className="support__title" id="support-title">
        {words.title}
      </h2>
      <p className="support__hint">{words.hint}</p>

      <a
        className="pill pill--solid support__call"
        href={`tel:+91${SUPPORT_NUMBER}`}
        aria-label={`${words.call}: ${SUPPORT_NUMBER}`}
      >
        <span aria-hidden="true">☎</span> {SUPPORT_NUMBER}
      </a>

      <p className="support__note">{words.notMedical}</p>
    </section>
  );
}
