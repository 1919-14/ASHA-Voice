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
        "Script yaad na rahe to 'Yeh example bolein' dabayein — poora visit ek hi baar mein bol deta hai.",
        "Neeche likhkar Bhejein bhi chalta hai; mic zaroori nahi. Samples se turant try karein.",
      ],
    },
    {
      title: "Sirf zaroori sawaal ka jawab dein",
      points: [
        "Jahan system ko shak ho, sirf wahi field poochhi jaati hai — sawaal bada likha aur bola jaata hai.",
        "Sahi ho to Haan, galat ho to Nahi — ek tap mein confirm.",
        "Number galat suna ho to 'Number likhein' se type karein, ya 'Bolkar batao' se bolein.",
      ],
    },
    {
      title: "Record apne aap save hota hai",
      points: [
        "Save hote hi 'Server par pahunch gaya' dikhta hai. Net na ho to record phone par reh kar baad mein sync hota hai.",
        "Nayi visit dabakar agla patient shuru karein — pichhla record apne aap Records mein chala jata hai.",
      ],
    },
    {
      title: "Records mein wapas dekhein",
      points: [
        "Har card par summary seedhi dikhti hai — kya hua, BP, mahine, agli visit.",
        "Kholein se poori visit khulti hai; Badlein se galti sudhar kar save karein.",
      ],
    },
    {
      title: "Tracker se karyalay ki taiyari karein",
      points: [
        "Range chunein — 7 din, 30 din, Is mahine (poora mahina) ya Sab — phir Check karein.",
        "Due soon mein woh mahilayein hain jinki agli visit ki tareekh nazdeek hai.",
      ],
    },
    {
      title: "Metrics se sach dekhein",
      points: [
        "System khula karein se dikhta hai ki har number kis saved record se bana — koi alag counter nahi.",
        "Is device par aur Server par ke aankde alag dikhte hain, to sync kitna hua turant pata chalta hai.",
      ],
    },
    {
      title: "Under the hood se andar dekhein",
      points: [
        "Zoom + / − se detail badhti hai; 100% par har layer ka kaam likha dikhta hai.",
        "Run dabane par asli calls dikhti hain — URL, status, kitna time laga, kya bheja aur kya mila.",
      ],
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
        "Can't remember the script? Tap 'Read this example' and it says a whole visit in one go.",
        "Or type below and send; no microphone needed. The samples let you try it instantly.",
      ],
    },
    {
      title: "Answer only what is asked",
      points: [
        "Only the field the system is unsure about is asked, large on screen and spoken aloud.",
        "Right? Yes. Wrong? No — one tap confirms it.",
        "Misheard number? Type it with 'Type the number', or say it with 'Say the number'.",
      ],
    },
    {
      title: "The record saves itself",
      points: [
        "As soon as it saves you see 'Reached the server'. With no internet it stays on the phone and syncs later.",
        "Tap New visit to start the next patient; the finished record moves to Records on its own.",
      ],
    },
    {
      title: "Open it again in Records",
      points: [
        "Every card leads with a summary — what happened, BP, months, next visit.",
        "Open shows the whole visit; Edit fixes a value and saves it.",
      ],
    },
    {
      title: "Prepare the register in Tracker",
      points: [
        "Pick a range — 7 days, 30 days, This month (the whole month) or All — then tap Check.",
        "Due soon lists the women whose next visit is coming up.",
      ],
    },
    {
      title: "Check the numbers in Metrics",
      points: [
        "Open the system view to see the saved records behind every number — nothing is kept as a separate counter.",
        "This device and the server are counted separately, so you can see at a glance how much has synced.",
      ],
    },
    {
      title: "Look inside with Under the hood",
      points: [
        "Zoom in and out for more detail; at 100% each layer explains what it does.",
        "Press Run to see the real calls — URL, status, how long it took, what was sent and what came back.",
      ],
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
        "स्क्रिप्ट याद न रहे तो 'यह उदाहरण बोलें' दबाएँ — पूरी विज़िट एक ही बार में बोल देता है।",
        "नीचे लिखकर भेजें भी चलता है; माइक ज़रूरी नहीं। सैंपल से तुरंत आज़माएँ।",
      ],
    },
    {
      title: "सिर्फ़ ज़रूरी सवाल का जवाब दें",
      points: [
        "जहाँ सिस्टम को शक हो, सिर्फ़ वही फ़ील्ड पूछी जाती है — सवाल बड़ा लिखा और बोला जाता है।",
        "सही हो तो हाँ, गलत हो तो नहीं — एक टैप में पुष्टि।",
        "नंबर गलत सुना हो तो 'संख्या लिखें' से टाइप करें, या 'बोलकर बताएँ' से बोलें।",
      ],
    },
    {
      title: "रिकॉर्ड अपने आप सहेजा जाता है",
      points: [
        "सहेजते ही 'सर्वर पर पहुँच गया' दिखता है। इंटरनेट न हो तो रिकॉर्ड फ़ोन पर रहकर बाद में सिंक होता है।",
        "नई विज़िट दबाकर अगला मरीज़ शुरू करें — पिछला रिकॉर्ड अपने आप रिकॉर्ड में चला जाता है।",
      ],
    },
    {
      title: "रिकॉर्ड में वापस देखें",
      points: [
        "हर कार्ड पर सारांश सीधा दिखता है — क्या हुआ, BP, महीने, अगली विज़िट।",
        "खोलें से पूरी विज़िट खुलती है; बदलें से गलती सुधारकर सहेजें।",
      ],
    },
    {
      title: "ट्रैकर से रजिस्टर की तैयारी करें",
      points: [
        "रेंज चुनें — 7 दिन, 30 दिन, इस महीने (पूरा महीना) या सब — फिर जाँचें दबाएँ।",
        "जल्दी आने वाली में वे महिलाएँ हैं जिनकी अगली विज़िट की तारीख़ नज़दीक है।",
      ],
    },
    {
      title: "आँकड़ों से सच देखें",
      points: [
        "सिस्टम खोलें से दिखता है कि हर संख्या किस सहेजे रिकॉर्ड से बनी — कोई अलग काउंटर नहीं।",
        "इस डिवाइस पर और सर्वर पर के आँकड़े अलग दिखते हैं, तो सिंक कितना हुआ तुरंत पता चलता है।",
      ],
    },
    {
      title: "अंदर की झलक देखें",
      points: [
        "ज़ूम + / − से ब्यौरा बढ़ता है; 100% पर हर परत का काम लिखा दिखता है।",
        "चलाएँ दबाने पर असली कॉल दिखती हैं — URL, स्टेटस, कितना समय लगा, क्या भेजा और क्या मिला।",
      ],
    },
  ],
};

const HELP: Record<Lang, HelpCopy> = { hinglish: HINGLISH, en: ENGLISH, hi: HINDI };

export function helpFor(lang: Lang): HelpCopy {
  return HELP[lang] ?? HINGLISH;
}
