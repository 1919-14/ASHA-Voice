/**
 * Copy for the in-app helper.
 *
 * Kept out of `Copy` for the same reason as `help.ts`: this is one self-contained
 * panel with its own greetings and suggestions, not a flat set of screen labels.
 * Every string exists in all three languages the app offers.
 */

import type { Lang } from "./api/types";

export interface ChatCopy {
  open: string;
  /** The words on the bottom launcher, so it reads as a chat and not a dot. */
  launcher: string;
  title: string;
  hint: string;
  close: string;
  placeholder: string;
  send: string;
  listen: string;
  listening: string;
  thinking: string;
  error: string;
  micDenied: string;
  voiceOn: string;
  voiceOff: string;
  greeting: string;
  note: string;
  replay: string;
  you: string;
}

const HINGLISH: ChatCopy = {
  open: "Madad bot kholen",
  launcher: "Sahayak se poochhein",
  title: "ASHA Sahayak",
  hint: "App ke bare mein poochhein — screen, bhasha, offline, account.",
  close: "Band karein",
  placeholder: "Sawaal likhein…",
  send: "Bhejein",
  listen: "Bolkar poochhein",
  listening: "Sun raha hoon… rukne par band karein.",
  thinking: "Soch raha hoon…",
  error: "Jawab nahi aaya. Dobara try karein.",
  micDenied: "Microphone band hai. Browser settings mein allow karein.",
  voiceOn: "Awaaz: on",
  voiceOff: "Awaaz: off",
  greeting: "Namaste! Main ASHA Sahayak hoon. Is app ke kisi bhi screen ke bare mein poochhein.",
  note: "Sirf app ki madad. Dawa ya ilaaj ki salah nahi.",
  replay: "Dobara sunein",
  you: "Aap",
};

const ENGLISH: ChatCopy = {
  open: "Open the help bot",
  launcher: "Ask Sahayak",
  title: "ASHA Sahayak",
  hint: "Ask about the app — any screen, language, offline use, your account.",
  close: "Close",
  placeholder: "Ask a question…",
  send: "Send",
  listen: "Ask by voice",
  listening: "Listening… tap stop when you finish.",
  thinking: "Thinking…",
  error: "No answer came back. Try again.",
  micDenied: "The microphone is blocked. Allow it in the browser settings.",
  voiceOn: "Voice: on",
  voiceOff: "Voice: off",
  greeting: "Hello! I am ASHA Sahayak. Ask me about any screen in this app.",
  note: "App help only. No medicine or treatment advice.",
  replay: "Play again",
  you: "You",
};

const HINDI: ChatCopy = {
  open: "सहायक बॉट खोलें",
  launcher: "सहायक से पूछें",
  title: "ASHA सहायक",
  hint: "ऐप के बारे में पूछें — स्क्रीन, भाषा, ऑफ़लाइन, खाता।",
  close: "बंद करें",
  placeholder: "सवाल लिखें…",
  send: "भेजें",
  listen: "बोलकर पूछें",
  listening: "सुन रहा हूँ… रुकने पर बंद करें।",
  thinking: "सोच रहा हूँ…",
  error: "जवाब नहीं आया। दोबारा कोशिश करें।",
  micDenied: "माइक्रोफ़ोन बंद है। ब्राउज़र सेटिंग में अनुमति दें।",
  voiceOn: "आवाज़: चालू",
  voiceOff: "आवाज़: बंद",
  greeting: "नमस्ते! मैं ASHA सहायक हूँ। इस ऐप की किसी भी स्क्रीन के बारे में पूछें।",
  note: "सिर्फ़ ऐप की मदद। दवा या इलाज की सलाह नहीं।",
  replay: "दोबारा सुनें",
  you: "आप",
};

const COPY: Record<Lang, ChatCopy> = { hinglish: HINGLISH, en: ENGLISH, hi: HINDI };

export function chatCopyFor(lang: Lang): ChatCopy {
  return COPY[lang] ?? HINGLISH;
}

/**
 * Two starter questions per screen. They are what the worker most often cannot
 * find, so the panel is useful before a single word is typed.
 */
const SUGGESTIONS: Record<Lang, Record<string, string[]>> = {
  hinglish: {
    visit: ["Visit kaise shuru karein?", "Mic kaam na kare to kya karein?"],
    listening: ["Bolte waqt ruk sakte hain?", "Note kab poora hua?"],
    review: ["Koi field galat ho to?", "Bharosa kam ka matlab?"],
    verifying: ["Sawaal skip kaise karein?", "Number galat suna to?"],
    keypad: ["Keypad se kya likhein?", "Galat number kaise sudharein?"],
    danger: ["Khatra screen par kya karein?", "108 kab call karein?"],
    saved: ["Sync nahi hua to?", "Nayi visit kaise shuru karein?"],
    records: ["Purana record kahan milega?", "Record kaise badlein?"],
    tracker: ["Agli visit ki tareekh kahan hai?", "Range kaise chunein?"],
    metrics: ["Ye number kahan se aaye?", "Kitna sync hua?"],
    under: ["Under the hood kya dikhata hai?", "Call fail kyun hui?"],
    help: ["Poora guide kahan hai?", "Screenshots kahan hain?"],
    summary: ["Summary print kaise karein?", "Kiski agli visit aane wali hai?"],
  },
  en: {
    visit: ["How do I start a visit?", "What if the microphone fails?"],
    listening: ["Can I pause while speaking?", "How do I finish the note?"],
    review: ["How do I fix a wrong field?", "What does low confidence mean?"],
    verifying: ["How do I skip a question?", "A number was heard wrong?"],
    keypad: ["What do I type on the keypad?", "How do I correct a number?"],
    danger: ["What do I do on the Danger screen?", "When should I call 108?"],
    saved: ["What if it did not sync?", "How do I start a new visit?"],
    records: ["Where is an old record?", "How do I edit a record?"],
    tracker: ["Where is the next visit date?", "How do I choose a range?"],
    metrics: ["Where do these numbers come from?", "How much has synced?"],
    under: ["What does Under the hood show?", "Why did a call fail?"],
    help: ["Where is the full guide?", "Where are the screenshots?"],
    summary: ["How do I print the summary?", "Who is due next?"],
  },
  hi: {
    visit: ["विज़िट कैसे शुरू करें?", "माइक काम न करे तो क्या करें?"],
    listening: ["बोलते समय रुक सकते हैं?", "नोट कब पूरा हुआ?"],
    review: ["कोई फ़ील्ड गलत हो तो?", "कम भरोसे का क्या मतलब?"],
    verifying: ["सवाल छोड़ें कैसे?", "नंबर गलत सुना तो?"],
    keypad: ["कीपैड पर क्या लिखें?", "गलत नंबर कैसे सुधारें?"],
    danger: ["खतरा स्क्रीन पर क्या करें?", "108 कब कॉल करें?"],
    saved: ["सिंक न हुआ तो?", "नई विज़िट कैसे शुरू करें?"],
    records: ["पुराना रिकॉर्ड कहाँ मिलेगा?", "रिकॉर्ड कैसे बदलें?"],
    tracker: ["अगली विज़िट की तारीख़ कहाँ है?", "रेंज कैसे चुनें?"],
    metrics: ["ये आँकड़े कहाँ से आए?", "कितना सिंक हुआ?"],
    under: ["अंदर की झलक क्या दिखाती है?", "कॉल फ़ेल क्यों हुई?"],
    help: ["पूरा गाइड कहाँ है?", "स्क्रीनशॉट कहाँ हैं?"],
    summary: ["सारांश छापें कैसे?", "अगली विज़िट किसकी है?"],
  },
};

export function suggestionsFor(lang: Lang, screen: string): string[] {
  const table = SUGGESTIONS[lang] ?? SUGGESTIONS.hinglish;
  return table[screen] ?? table.visit ?? [];
}
