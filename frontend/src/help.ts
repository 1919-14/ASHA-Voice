/**
 * The "how to use it" page copy, in the three languages the app offers.
 *
 * Kept out of `Copy` because the steps are structured (title + numbered points),
 * not one flat label. The numbered points line up with the marker numbers drawn
 * over each screenshot in `screens/Help.tsx`.
 */

import type { Lang } from "./api/types";

export interface HelpStep {
  title: string;
  points: string[];
}

export interface HelpCopy {
  title: string;
  hint: string;
  steps: HelpStep[];
}

const HINGLISH: HelpCopy = {
  title: "Kaise chalayein",
  hint: "Screenshot ke nambar usi button par hain. Ek visit 2 minute mein.",
  steps: [
    {
      title: "Visit shuru karein",
      points: [
        "Bolo / Speak dabayein, phir visit bolein — naam, gaon, BP, mahine. Ruk kar soch sakte hain; 'Ho gaya' dabane tak hum sunte rahenge.",
        "Sample dabayein — Sunita, Meena, Kavita se turant try karein.",
        "Ya neeche likhkar Bhejein; mic zaroori nahi.",
      ],
    },
    {
      title: "Sirf zaroori sawaal ka jawab dein",
      points: [
        "Sawaal bada dikhega aur bola jayega. Sahi ho to Haan, galat ho to Nahi.",
        "Haan ya Nahi — ek tap mein confirm.",
        "Bolkar batao se sahi number bolein, ya Number likhein se type karein.",
      ],
    },
    {
      title: "Record apne aap save hota hai",
      points: [
        "Summary, fields aur alerts ke saath record save hota hai — internet na ho to bhi.",
      ],
    },
    {
      title: "Records mein wapas dekhein",
      points: [
        "Har card par Summary seedha dikhti hai.",
        "Kholein se poori visit khulti hai; Badlein se galti sudhar kar save karein.",
      ],
    },
    {
      title: "Metrics se sach dekhein",
      points: ["Har number saved records se banta hai — is device par aur server par."],
    },
  ],
};

const ENGLISH: HelpCopy = {
  title: "How to use it",
  hint: "The numbers on each screenshot point at the control. One visit takes 2 minutes.",
  steps: [
    {
      title: "Start a visit",
      points: [
        "Tap Speak, then say the visit — name, village, BP, months. Pause to think; we keep listening until you tap Done.",
        "Tap a sample — Sunita, Meena, Kavita — to try it instantly.",
        "Or type below and send; no microphone needed.",
      ],
    },
    {
      title: "Answer only what is asked",
      points: [
        "The question is large and spoken aloud. Right? Yes. Wrong? No.",
        "One tap on Yes or No confirms it.",
        "Answer by voice speaks the correct number; Type the number enters it.",
      ],
    },
    {
      title: "The record saves itself",
      points: ["Saved with a summary, fields and any alerts — even with no internet."],
    },
    {
      title: "Open it again in Records",
      points: [
        "Every card shows its summary right away.",
        "Open shows the whole visit; Edit fixes a value and saves it.",
      ],
    },
    {
      title: "Check the numbers in Metrics",
      points: ["Every number is computed from saved records — on this device and on the server."],
    },
  ],
};

const HINDI: HelpCopy = {
  title: "कैसे चलाएँ",
  hint: "स्क्रीनशॉट के नंबर उसी बटन पर हैं। एक विज़िट 2 मिनट में।",
  steps: [
    {
      title: "विज़िट शुरू करें",
      points: [
        "बोलें / Speak दबाएँ, फिर विज़िट बोलें — नाम, गाँव, BP, महीने। रुककर सोच सकते हैं; 'हो गया' दबाने तक हम सुनते रहेंगे।",
        "सैंपल दबाएँ — सुनीता, मीना, कविता से तुरंत आज़माएँ।",
        "या नीचे लिखकर भेजें; माइक ज़रूरी नहीं।",
      ],
    },
    {
      title: "सिर्फ़ ज़रूरी सवाल का जवाब दें",
      points: [
        "सवाल बड़ा दिखेगा और बोला जाएगा। सही हो तो हाँ, गलत हो तो नहीं।",
        "हाँ या नहीं — एक टैप में पुष्टि।",
        "बोलकर बताएँ से सही नंबर बोलें, या संख्या लिखें से टाइप करें।",
      ],
    },
    {
      title: "रिकॉर्ड अपने आप सहेजा जाता है",
      points: [
        "सारांश, फ़ील्ड और अलर्ट के साथ रिकॉर्ड सहेजा जाता है — इंटरनेट न हो तो भी।",
      ],
    },
    {
      title: "रिकॉर्ड में वापस देखें",
      points: [
        "हर कार्ड पर सारांश सीधा दिखता है।",
        "खोलें से पूरी विज़िट खुलती है; बदलें से गलती सुधारकर सहेजें।",
      ],
    },
    {
      title: "आँकड़ों से सच देखें",
      points: ["हर संख्या सहेजे गए रिकॉर्ड से बनती है — इस डिवाइस पर और सर्वर पर।"],
    },
  ],
};

const HELP: Record<Lang, HelpCopy> = { hinglish: HINGLISH, en: ENGLISH, hi: HINDI };

export function helpFor(lang: Lang): HelpCopy {
  return HELP[lang] ?? HINGLISH;
}
