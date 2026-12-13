/**
 * All user-facing copy, in the three languages the app offers.
 *
 * Wording follows `07_ENGINE_SPEC.md` section 8 and `17_DESIGN.md` section 8:
 * calm, short, never blaming the person speaking.
 */

import type { Lang } from "./api/types";

export interface Copy {
  headline: string;
  subheadline: string;
  mic: string;
  trust: string;

  language: string;
  langHindi: string;
  langEnglish: string;
  langHinglish: string;

  noise: string;
  quiet: string;
  noisy: string;

  samples: string;
  sampleLabel: string;

  listening: string;
  listeningHint: string;
  listeningHeardLabel: string;
  listeningMore: string;
  finishSpeaking: string;
  cancel: string;

  reviewTitle: string;
  reviewHint: string;
  manualFormOpen: string;
  manualFormShort: string;
  manualFormTitle: string;
  manualFormHint: string;
  manualFormApply: string;
  manualFormClose: string;
  manualFormBlank: string;
  manualFormInvalid: string;
  manualFormError: string;
  checkTodayTitle: string;
  checkTodayHint: string;
  checkTodayHide: string;
  scriptTitle: string;
  scriptHint: string;
  scriptOrder: string[];
  scriptExample: string;
  scriptNote: string;
  scriptTry: string;
  nothingFound: string;
  continueLabel: string;
  confidence: string;
  needsCheck: string;

  hearAgain: string;
  whyLabel: string;
  skipLabel: string;
  skipReasonLabel: string;
  skipReasonPlaceholder: string;
  skipSave: string;
  yes: string;
  no: string;
  answerByVoice: string;
  answerVoiceFailed: string;
  questionLabel: string;
  askCorrect: string;

  keypadTitle: string;
  keypadHint: string;
  submit: string;
  back: string;

  dangerTitle: string;
  dangerSub: string;
  referralTitle: string;
  referralHelp: string;
  call108: string;
  assists: string;

  savedTitle: string;
  savedPending: string;
  synced: string;
  syncNow: string;
  syncing: string;
  syncFailed: string;
  savedHint: string;
  newVisit: string;

  typeInstead: string;
  typePlaceholder: string;
  send: string;

  online: string;
  offline: string;
  retry: string;
  micUnsupported: string;
  micDenied: string;
  serverDown: string;
  processing: string;

  debug: string;
  copyJson: string;
  copied: string;
  tabVisit: string;
  tabTracker: string;
  tabRecords: string;
  tabMetrics: string;
  tabUnder: string;
  tabHelp: string;
  recordsTitle: string;
  recordsCount: string;
  recordsEmpty: string;
  pendingLabel: string;
  syncedLabel: string;
  fieldsLabel: string;
  readbackLabel: string;
  trendLabel: string;
  correctedLabel: string;
  knownCondition: string;
  openIssue: string;
  curedButton: string;
  stillButton: string;
  undoLabel: string;
  issueChipsLabel: string;
  /** ARB: provenance marker when a value was not decided by the rules. */
  sourceLlm: string;
  sourceGliner: string;
  stillNotice: string;
  refresh: string;
  trackerTitle: string;
  trackerHint: string;
  rangeLabel: string;
  range7: string;
  range30: string;
  rangeThisMonth: string;
  trackerCheck: string;
  trackerCheckHint: string;
  trackerCheckedHint: string;
  rangeAll: string;
  fromLabel: string;
  toLabel: string;
  rangeInvalid: string;
  surveysLabel: string;
  patientsLabel: string;
  untrackedLabel: string;
  deadlineTitle: string;
  deadlineHint: string;
  deadlineEmpty: string;
  statusOverdue: string;
  statusToday: string;
  statusSoon: string;
  statusLater: string;
  daysOverdue: string;
  dayLeft: string;
  daysLeft: string;
  dueOn: string;
  lastVisitOn: string;
  startVisit: string;
  nextSurveyLabel: string;
  nextSurveyHint: string;
  nextSurveyNone: string;
  nextSurveySave: string;
  nextSurveyClear: string;
  nextSurveyInvalid: string;
  metricsTitle: string;
  metricsHint: string;
  sessionLabel: string;
  serverLabel: string;
  recordsLabel: string;
  autoAcceptedLabel: string;
  medianLabel: string;
  serverMetricsDown: string;
  qualityLabel: string;
  qualityEmpty: string;
  qualityEstimate: string;
  qualitySample: string;
  qualityDrift: string;
  learnedLabel: string;
  learnedEmpty: string;
  learnedCountLabel: string;
  forgetLearning: string;
  shareLabel: string;
  shareToggle: string;
  shareHint: string;
  transparencyOpen: string;
  transparencyTitle: string;
  transparencyIntro: string;
  transparencyClose: string;
  transparencyWhatLeaves: string;
  transparencyWhatLeavesBody: string;
  transparencyFleet: string;
  transparencyFleetBody: string;
  transparencyDevices: string;
  transparencyThreshold: string;
  transparencyPublished: string;
  transparencyFleetEmpty: string;
  transparencyFleetNote: string;
  transparencyFleetDown: string;
  transparencyBenchmarks: string;
  transparencyBenchmarksBody: string;
  transparencyReadbacksPerVisit: string;
  transparencyAutoAcceptedRate: string;
  transparencyLocal: string;
  transparencyLocalBody: string;
  transparencyFooter: string;
  noApi: string;
  editField: string;
  saveEdit: string;
  fixTranscript: string;
  transcriptLabel: string;
  cloudSpeech: string;
  privacyCloud: string;
  startRecording: string;
  stopRecording: string;
  recording: string;
  cloudFailed: string;
  audioQueueTitle: string;
  audioQueueHint: string;
  audioQueueLocalOnly: string;
  audioQueueEmpty: string;
  audioQueueStored: string;
  audioQueueDeleteHint: string;
  audioQueueTranscribe: string;
  audioQueueDelete: string;
  audioQueueNoKey: string;
  audioQueueConsent: string;
  audioQueueBusy: string;
  audioQueueFailed: string;
  engineRules: string;
  engineAi: string;
  engineSemantic: string;
  engineSemanticAi: string;
  aiAssistOff: string;
  summaryLabel: string;
  expandRecord: string;
  collapseRecord: string;
  editRecord: string;
  noSpeechSpoken: string;
  nothingFoundSpoken: string;
  recordEditHint: string;
}

const HINGLISH: Copy = {
  headline: "Bolo. Hum sunenge.",
  subheadline: "Visit ki baat bolein, hum sirf zaroori cheezein poochhenge.",
  mic: "Bolo / Speak",
  trust: "Saving offline · Hindi · English · Hinglish · Assists, never diagnoses",

  language: "Bhasha",
  langHindi: "हिंदी",
  langEnglish: "English",
  langHinglish: "Hinglish",

  noise: "Awaaz",
  quiet: "Shaant",
  noisy: "Shor",

  samples: "Samples",
  sampleLabel: "Sample bolein",

  listening: "Sun raha hoon",
  listeningHint: "Bolein, hum sun rahe hain.",
  listeningHeardLabel: "Ab tak suna",
  listeningMore: "Aap ruk kar soch sakte hain — 'Ho gaya' dabane tak hum sunte rahenge.",
  finishSpeaking: "Ho gaya",
  cancel: "Rukein",

  reviewTitle: "Aapne kya kaha",
  reviewHint: "Sirf uncertain cheezein verify hongi.",
  manualFormOpen: "Poora form",
  manualFormShort: "Mic fail ya shor? Sab fields khud likhein",
  manualFormTitle: "Poora visit form",
  manualFormHint: "Speech se mila data bhara hai. Baaki fields khud likhein; phir review par wapas aayein.",
  manualFormApply: "Ye details use karein",
  manualFormClose: "Review par wapas",
  manualFormBlank: "Chunein",
  manualFormInvalid: "Sahi value likhein",
  manualFormError: "Kuch fields check karein.",
  checkTodayTitle: "Aaj check karein",
  checkTodayHint: "Sirf is phone ke local records se · 2 tak",
  checkTodayHide: "Card chhupao, sirf notification tab rakho",
  scriptTitle: "Aise bolein",
  scriptHint: "Isi order mein bolne se ek hi baar mein saara data mil jata hai",
  scriptOrder: [
    "Naam",
    "Guardian",
    "Tola / mohalla",
    "Gaon",
    "Phone",
    "Visit type",
    "LMP ya mahine",
    "BP",
    "Wajan",
    "Hb",
    "Sugar",
    "Lakshan",
    "Purani bimari",
    "Operation",
    "Dawa",
    "Agli visit",
  ],
  scriptExample:
    "Mera naam Sunita Devi hai, guardian Ramlal, tola Naya Mohalla, gaon Rampur, phone 9876543210. Meri umar pachchees saal hai. Yeh ANC visit hai, do mahine ki pregnant hoon, LMP 10 October. Mera BP 110/70 hai, wajan 52 kilo, HB 11, sugar 98. Do din se bukhar hai. Thyroid aur anemia hai. Teen saal pehle operation hua tha. Roz iron ki goli aur calcium leti hoon. 30 IFA goli di gayi. Agli visit ek mahine baad.",
  scriptNote:
    "Script yaad na rahe to koi baat nahi. Jo chhoot gaya, system khud poochh lega — aap bas bolte rahiye.",
  scriptTry: "Yeh example bolein",
  nothingFound: "Is awaaz se koi field samajh nahi aaya. Dobara bolein, ya sample try karein.",
  continueLabel: "Aage badhein",
  confidence: "Bharosa",
  needsCheck: "Check karna hai",

  hearAgain: "Dobara sunein",
  whyLabel: "Kyun?",
  skipLabel: "Skip karein",
  skipReasonLabel: "Kyun nahi? (reason likhein)",
  skipReasonPlaceholder: "Jaise: is patient ko BP nahi hai",
  skipSave: "Skip save karein",
  yes: "Haan",
  no: "Nahi",
  answerByVoice: "Bolkar batao",
  answerVoiceFailed: "Awaaz nahi aayi. Phir se bolein, ya keypad se likhein.",
  questionLabel: "Sawaal",
  askCorrect: "Sahi value bolein.",

  keypadTitle: "Number likhein",
  keypadHint: "Bade button dabayein.",
  submit: "Theek hai",
  back: "Wapas",

  dangerTitle: "Dhyan dein",
  dangerSub: "Khatre ka sanket ho sakta hai. Kripya protocol ke anusaar refer karne par vichar karein.",
  referralTitle: "Referral",
  referralHelp:
    "Protocol ke anusaar refer karein. Turant madad chahiye to 108 par call karein (jahan uplabdh ho).",
  call108: "108 par call karein",
  assists: "This assists and does not diagnose.",

  savedTitle: "Record save ho gaya.",
  savedPending: "Offline saved, will sync later",
  synced: "Server par pahunch gaya",
  syncNow: "Sync karein",
  syncing: "Sync ho raha hai…",
  syncFailed: "Sync nahi hua, dobara try karein",
  savedHint: "Aage ki visit ke liye taiyaar.",
  newVisit: "Nayi visit",

  typeInstead: "Likhkar dein",
  typePlaceholder: "Yahan likhein…",
  send: "Bhejein",

  online: "Online",
  offline: "Offline",
  retry: "Dobara",
  micUnsupported: "Is browser mein awaaz support nahi hai. Sample ya typing use karein.",
  micDenied: "Microphone band hai. Browser settings mein allow karein.",
  serverDown: "Server se connection nahi bana. Sample ya typing se try karein.",
  processing: "Samajh rahe hain…",

  debug: "Debug",
  copyJson: "Copy transcript JSON",
  copied: "Copy ho gaya",
  tabVisit: "Visit",
  tabTracker: "Tracker",
  tabRecords: "Records",
  tabMetrics: "Metrics",
  tabUnder: "Under the hood",
  tabHelp: "Madad",
  recordsTitle: "Records",
  recordsCount: "record",
  recordsEmpty: "Abhi koi record nahi. Ek visit bolein.",
  pendingLabel: "pending",
  syncedLabel: "synced",
  fieldsLabel: "fields",
  readbackLabel: "poochha",
  trendLabel: "Pichhli visit se badlav",
  correctedLabel: "badla",
  knownCondition: "Purani bimari",
  openIssue: "Abhi chal rahi",
  curedButton: "Theek ho gaya",
  stillButton: "Abhi bhi hai",
  undoLabel: "Wapas",
  issueChipsLabel: "Purani bimari aur abhi chal rahi bimari",
  sourceLlm: "Model se check",
  sourceGliner: "Semantic se",
  stillNotice: "Abhi bhi hai — record me rahega.",
  refresh: "Refresh",
  trackerTitle: "Tracker",
  trackerHint: "Kitne survey hue, aur kiski agli visit ki tareekh aa rahi hai.",
  rangeLabel: "Kitne din",
  range7: "7 din",
  range30: "30 din",
  rangeThisMonth: "Is mahine",
  trackerCheck: "Check karein",
  trackerCheckHint: "Date range chunein, phir Check dabayein.",
  trackerCheckedHint: "Ginti is chuni hui range ke hisaab se hai.",
  rangeAll: "Sab",
  fromLabel: "Se",
  toLabel: "Tak",
  rangeInvalid: "Tareekh galat hai — 'Se' 'Tak' se pehle honi chahiye.",
  surveysLabel: "survey",
  patientsLabel: "log",
  untrackedLabel: "bina next date",
  deadlineTitle: "Agli visit ki tareekh",
  deadlineHint: "Jinki agli visit aane wali hai",
  deadlineEmpty: "Is samay me koi agli tareekh nahi hai.",
  statusOverdue: "Late",
  statusToday: "Aaj",
  statusSoon: "Jald",
  statusLater: "Aage",
  daysOverdue: "din late",
  dayLeft: "din bacha",
  daysLeft: "din bache",
  dueOn: "Tareekh",
  lastVisitOn: "Pichhli visit",
  startVisit: "Visit shuru karein",
  nextSurveyLabel: "Agli survey ki tareekh",
  nextSurveyHint: "Khaali chhodein to koi date nahi.",
  nextSurveyNone: "Koi date nahi",
  nextSurveySave: "Date rakhein",
  nextSurveyClear: "Date hataayein",
  nextSurveyInvalid: "Tareekh aaj ya uske baad ki honi chahiye.",
  metricsTitle: "Metrics",
  metricsHint: "Har number stored records se bana hai, kisi counter se nahi.",
  sessionLabel: "Is device par",
  serverLabel: "Server par",
  recordsLabel: "records",
  autoAcceptedLabel: "apne aap sahi",
  medianLabel: "median time",
  serverMetricsDown: "Server totals nahi mile.",
  qualityLabel: "Quality check (audit)",
  qualityEmpty: "Abhi koi audit nahi hua. 5% green fields ka random check hota hai.",
  qualityEstimate: "silent error (95% CI)",
  qualitySample: "audit kiye gaye fields",
  qualityDrift: "Recent audits me pehle se zyada galtiyan mili hain.",
  learnedLabel: "Is device ne kya seekha",
  learnedEmpty: "Abhi kuch nahi seekha.",
  learnedCountLabel: "confirm kiye naam/gaon ya spelling",
  forgetLearning: "Seekha hua bhool jayein",
  shareLabel: "Ginti share karein (simulation)",
  shareToggle: "Ginti share karein",
  shareHint: "Band rehta hai. Chalu karne par sirf ginti jaati hai, naam nahi. Teen device se kam par kuch publish nahi hota. Yeh federated learning nahi hai.",
  transparencyOpen: "System khula karein",
  transparencyTitle: "Poora system khula",
  transparencyIntro:
    "Yahan dikhta hai ki kya naapa jaata hai, kya device se bahar jaata hai, aur kya abhi simulation hai.",
  transparencyClose: "Band karein",
  transparencyWhatLeaves: "Device se kya bahar jaata hai",
  transparencyWhatLeavesBody:
    "Sirf transcript text (aur cloud awaaz on ho to audio) server jaata hai. Naam, gaon aur patient data tumhare device par rehta hai. Correction counts sirf tab jaate hain jab tum share on karo — bina naam ke.",
  transparencyFleet: "Saare workers (federated analytics)",
  transparencyFleetBody:
    "Server par sirf anonymous counts. Teen device se kam par kuch publish nahi hota.",
  transparencyDevices: "devices reporting",
  transparencyThreshold: "k threshold",
  transparencyPublished: "published keys",
  transparencyFleetEmpty: "Abhi koi key 3 devices tak nahi pahunchi.",
  transparencyFleetNote:
    "Yeh federated learning nahi hai. Koi model train nahi hota, secure aggregation nahi hai.",
  transparencyFleetDown: "Federated totals nahi mile.",
  transparencyBenchmarks: "Stored records se benchmarks",
  transparencyBenchmarksBody:
    "Yeh numbers is demo ke stored records se live bane hain. Clinical validation nahi.",
  transparencyReadbacksPerVisit: "read-backs per visit",
  transparencyAutoAcceptedRate: "auto-accepted",
  transparencyLocal: "Is device par",
  transparencyLocalBody:
    "Corrections se spelling aur naam yaad rehte hain, agla extraction behtar hota hai. Kabhi bhi bhool sakte hain.",
  transparencyFooter: "Demo data only. Koi real patient data nahi. Not medical advice.",
  noApi: "no API",
  editField: "Badlein",
  saveEdit: "Save karein",
  fixTranscript: "Theek karke dobara",
  transcriptLabel: "Jo suna gaya",
  cloudSpeech: "Cloud awaaz",
  privacyCloud: "Cloud awaaz on hone par recording aur text phone se bahar jaate hain. Sirf demo data.",
  startRecording: "Record karein",
  stopRecording: "Rokein",
  recording: "Record ho raha hai…",
  cloudFailed: "Cloud awaaz nahi chali. Browser wala try karein.",
  audioQueueTitle: "Phone par awaaz note",
  audioQueueHint:
    "Browser sun nahi pa raha? Chhota recording karein. Recording tab tak is phone par rehti hai jab tak aap use delete na karein.",
  audioQueueLocalOnly:
    "Recording sirf is phone par rehti hai. Apne aap kahin nahi jaati. Delete karne par phone se hat jaati hai.",
  audioQueueEmpty: "Abhi koi recording saved nahi hai.",
  audioQueueStored: "Phone par saved recording",
  audioQueueDeleteHint: "Is recording ko is phone se hamesha ke liye delete karein.",
  audioQueueTranscribe: "Text mein badlein",
  audioQueueDelete: "Recording delete karein",
  audioQueueNoKey: "Abhi recording ko text mein badalna available nahi hai. Aap ise manual review ke liye phone par rakh sakte hain.",
  audioQueueConsent:
    "Main is recording ko text mein badalne ke liye bhejne ki anumati deta/deti hoon. Ye har recording ke liye alag hai.",
  audioQueueBusy: "Text mein badal raha hai…",
  audioQueueFailed: "Recording text mein nahi badal payi. Ye phone par safe hai; dobara try karein ya delete karein.",
  engineRules: "Rules",
  engineAi: "Rules + AI",
  engineSemantic: "Rules + Semantic",
  engineSemanticAi: "Rules + AI + Semantic",
  aiAssistOff: "AI assist: key nahi hai",
  summaryLabel: "Summary",
  expandRecord: "Kholein",
  collapseRecord: "Band karein",
  editRecord: "Badlein",
  noSpeechSpoken: "Awaaz nahi aa rahi hai. Phone paas laakar dobara boliye.",
  nothingFoundSpoken: "Kuch samajh nahi aaya. Dobara boliye ya sample try karein.",
  recordEditHint: "Values badal kar save karein.",
};

const ENGLISH: Copy = {
  headline: "Speak. We listen.",
  subheadline: "Tell me about the visit. I will only ask about what I am unsure of.",
  mic: "Speak",
  trust: "Saving offline · Hindi · English · Hinglish · Assists, never diagnoses",

  language: "Language",
  langHindi: "हिंदी",
  langEnglish: "English",
  langHinglish: "Hinglish",

  noise: "Sound",
  quiet: "Quiet",
  noisy: "Noisy",

  samples: "Samples",
  sampleLabel: "Try a sample",

  listening: "Listening",
  listeningHint: "Speak now.",
  listeningHeardLabel: "Heard so far",
  listeningMore: "You can pause to think — we keep listening until you tap Done.",
  finishSpeaking: "Done",
  cancel: "Stop",

  reviewTitle: "What I heard",
  reviewHint: "Only the uncertain fields will be checked.",
  manualFormOpen: "Full form",
  manualFormShort: "Mic failed or noisy? Enter every field yourself",
  manualFormTitle: "Full visit form",
  manualFormHint: "Extracted values are filled in. Add or correct the rest, then return to review.",
  manualFormApply: "Use these details",
  manualFormClose: "Back to review",
  manualFormBlank: "Select",
  manualFormInvalid: "Enter a valid value",
  manualFormError: "Check the highlighted fields.",
  checkTodayTitle: "Check today",
  checkTodayHint: "From this phone's local records only · up to 2",
  checkTodayHide: "Hide the card, keep only the notification tab",
  scriptTitle: "Say it like this",
  scriptHint: "Speaking in this order gets every field in one pass",
  scriptOrder: [
    "Name",
    "Guardian",
    "Tola / mohalla",
    "Village",
    "Phone",
    "Visit type",
    "LMP or months",
    "BP",
    "Weight",
    "Hb",
    "Sugar",
    "Symptoms",
    "Known conditions",
    "Operation",
    "Medicines",
    "Next visit",
  ],
  scriptExample:
    "My name is Sunita Devi, guardian Ramlal, tola Naya Mohalla, village Rampur, phone 9876543210. I am twenty-five years old. This is an ANC visit, two months pregnant, LMP 10 October. My BP is 110/70, weight 52 kilos, Hb 11, sugar 98. I have had fever for two days. I have thyroid and anemia. I had an operation three years ago. I take an iron tablet and calcium daily, and 30 IFA tablets were given. Next visit in one month.",
  scriptNote:
    "If you forget the script, nothing breaks. The system asks for whatever is still missing — you just keep talking.",
  scriptTry: "Speak this example",
  nothingFound: "No fields could be read from that. Try again, or use a sample.",
  continueLabel: "Continue",
  confidence: "Confidence",
  needsCheck: "Needs a check",

  hearAgain: "Hear it again",
  whyLabel: "Why?",
  skipLabel: "Skip",
  skipReasonLabel: "Why not? (enter a reason)",
  skipReasonPlaceholder: "For example: this patient does not have BP",
  skipSave: "Save skip",
  yes: "Yes",
  no: "No",
  answerByVoice: "Answer by voice",
  answerVoiceFailed: "Didn't catch that. Try again, or type it below.",
  questionLabel: "Question",
  askCorrect: "Please say the correct value.",

  keypadTitle: "Type the number",
  keypadHint: "Large keys, no small targets.",
  submit: "Done",
  back: "Back",

  dangerTitle: "Please note",
  dangerSub: "Possible danger sign. Please consider referral as per protocol.",
  referralTitle: "Referral",
  referralHelp:
    "Refer as per protocol. If you need urgent help, call 108 (where available).",
  call108: "Call 108",
  assists: "This assists and does not diagnose.",

  savedTitle: "Record saved.",
  savedPending: "Saved offline, will sync later",
  synced: "Synced to the server",
  syncNow: "Sync now",
  syncing: "Syncing…",
  syncFailed: "Sync failed, try again",
  savedHint: "Ready for the next visit.",
  newVisit: "New visit",

  typeInstead: "Type instead",
  typePlaceholder: "Type here…",
  send: "Send",

  online: "Online",
  offline: "Offline",
  retry: "Try again",
  micUnsupported: "This browser has no voice support. Use a sample or type instead.",
  micDenied: "The microphone is blocked. Allow it in the browser settings.",
  serverDown: "The server did not answer. Try a sample or type instead.",
  processing: "Understanding…",

  debug: "Debug",
  copyJson: "Copy transcript JSON",
  copied: "Copied",
  tabVisit: "Visit",
  tabTracker: "Tracker",
  tabRecords: "Records",
  tabMetrics: "Metrics",
  tabUnder: "Under the hood",
  tabHelp: "Help",
  recordsTitle: "Records",
  recordsCount: "records",
  recordsEmpty: "No records yet. Record a visit.",
  pendingLabel: "pending",
  syncedLabel: "synced",
  fieldsLabel: "fields",
  readbackLabel: "read back",
  trendLabel: "Change since the last visit",
  correctedLabel: "corrected",
  knownCondition: "Known condition",
  openIssue: "Still ongoing",
  curedButton: "Cured",
  stillButton: "Still there",
  undoLabel: "Undo",
  issueChipsLabel: "Known and ongoing conditions",
  sourceLlm: "Checked by model",
  sourceGliner: "Semantic check",
  stillNotice: "Still there — it stays on the record.",
  refresh: "Refresh",
  trackerTitle: "Tracker",
  trackerHint: "How many surveys are done, and whose next visit date is coming up.",
  rangeLabel: "Days",
  range7: "7 days",
  range30: "30 days",
  rangeThisMonth: "This month",
  trackerCheck: "Check",
  trackerCheckHint: "Choose a date range, then press Check.",
  trackerCheckedHint: "The counts below use this range.",
  rangeAll: "All",
  fromLabel: "From",
  toLabel: "To",
  rangeInvalid: "That date is not right — From must be before To.",
  surveysLabel: "surveys",
  patientsLabel: "people",
  untrackedLabel: "no next date",
  deadlineTitle: "Next visit dates",
  deadlineHint: "People whose next visit is coming up",
  deadlineEmpty: "No next dates in this time.",
  statusOverdue: "Late",
  statusToday: "Today",
  statusSoon: "Soon",
  statusLater: "Later",
  daysOverdue: "days late",
  dayLeft: "day left",
  daysLeft: "days left",
  dueOn: "Due",
  lastVisitOn: "Last visit",
  startVisit: "Start visit",
  nextSurveyLabel: "Next survey date",
  nextSurveyHint: "Leave empty for no date.",
  nextSurveyNone: "No date",
  nextSurveySave: "Save date",
  nextSurveyClear: "Clear date",
  nextSurveyInvalid: "Pick today or a later date.",
  metricsTitle: "Metrics",
  metricsHint: "Every number is computed from stored records, never from a counter.",
  sessionLabel: "On this device",
  serverLabel: "On the server",
  recordsLabel: "records",
  autoAcceptedLabel: "auto accepted",
  medianLabel: "median time",
  serverMetricsDown: "Server totals unavailable.",
  qualityLabel: "Quality check (audits)",
  qualityEmpty: "No audits yet. 5% of accepted fields are checked at random.",
  qualityEstimate: "silent error (95% CI)",
  qualitySample: "fields audited",
  qualityDrift: "Recent audits found more errors than before.",
  learnedLabel: "Learned on this device",
  learnedEmpty: "Nothing learned yet.",
  learnedCountLabel: "confirmed names, villages or spellings",
  forgetLearning: "Forget learned corrections",
  shareLabel: "Share counts (simulation)",
  shareToggle: "Share anonymous correction counts",
  shareHint: "Off by default. When on, only counts leave this device, never names. Nothing is published from fewer than three devices. This is analytics, not federated learning.",
  transparencyOpen: "Open system transparency",
  transparencyTitle: "Full system transparency",
  transparencyIntro:
    "Here is exactly what is measured, what leaves the device, and what is still simulated.",
  transparencyClose: "Close",
  transparencyWhatLeaves: "What leaves this device",
  transparencyWhatLeavesBody:
    "Only the transcript text (and audio if cloud speech is on) is sent to the server. Names, villages and patient details stay on your device. Correction counts leave only when you turn sharing on — without names.",
  transparencyFleet: "Across all workers (federated analytics)",
  transparencyFleetBody:
    "The server holds anonymous counts only. Nothing is published from fewer than three devices.",
  transparencyDevices: "devices reporting",
  transparencyThreshold: "k threshold",
  transparencyPublished: "published keys",
  transparencyFleetEmpty: "No key has reached 3 devices yet.",
  transparencyFleetNote:
    "This is not federated learning. No model is trained and there is no secure aggregation.",
  transparencyFleetDown: "Federated totals unavailable.",
  transparencyBenchmarks: "Benchmarks from stored records",
  transparencyBenchmarksBody:
    "These numbers are computed live from this demo's stored records. They are not clinical validation.",
  transparencyReadbacksPerVisit: "read-backs per visit",
  transparencyAutoAcceptedRate: "auto-accepted",
  transparencyLocal: "On this device",
  transparencyLocalBody:
    "Corrections teach local spelling and names so the next extraction is better. You can forget them at any time.",
  transparencyFooter: "Demo data only. No real patient data. Not medical advice.",
  noApi: "no API",
  editField: "Edit",
  saveEdit: "Save",
  fixTranscript: "Fix and retry",
  transcriptLabel: "What was heard",
  cloudSpeech: "Cloud speech",
  privacyCloud: "With cloud speech on, the recording and its text leave this phone. Demo data only.",
  startRecording: "Record",
  stopRecording: "Stop",
  recording: "Recording…",
  cloudFailed: "Cloud speech failed. Try the browser recogniser.",
  audioQueueTitle: "Voice note on this phone",
  audioQueueHint:
    "Browser cannot listen? Record a short note. It stays on this phone until you delete it.",
  audioQueueLocalOnly:
    "The recording stays on this phone. It is not sent anywhere automatically. Delete removes it from the phone.",
  audioQueueEmpty: "No recording saved on this phone yet.",
  audioQueueStored: "Recording saved on this phone",
  audioQueueDeleteHint: "Delete this recording and its audio from this phone.",
  audioQueueTranscribe: "Turn into text",
  audioQueueDelete: "Delete recording",
  audioQueueNoKey: "Turning recordings into text is not available right now. You can keep this recording on the phone for manual review.",
  audioQueueConsent:
    "I agree to send this recording to be turned into text. This applies to this recording only.",
  audioQueueBusy: "Turning into text…",
  audioQueueFailed: "Could not turn this recording into text. It is safe on the phone; try again or delete it.",
  engineRules: "Rules",
  engineAi: "Rules + AI",
  engineSemantic: "Rules + Semantic",
  engineSemanticAi: "Rules + AI + Semantic",
  aiAssistOff: "AI assist: key not set",
  summaryLabel: "Summary",
  expandRecord: "Open",
  collapseRecord: "Close",
  editRecord: "Edit",
  noSpeechSpoken: "I did not hear anything. Move closer and speak again.",
  nothingFoundSpoken: "I could not read that. Try again or use a sample.",
  recordEditHint: "Change values and save.",
};

const HINDI: Copy = {
  ...ENGLISH,
  noApi: "API नहीं",
  transparencyOpen: "सिस्टम की खुली जानकारी",
  transparencyTitle: "पूरा सिस्टम खुला",
  transparencyIntro:
    "यहाँ दिखता है कि क्या मापा जाता है, क्या डिवाइस से बाहर जाता है, और क्या अभी सिमुलेशन है।",
  transparencyClose: "बंद करें",
  transparencyWhatLeaves: "डिवाइस से क्या बाहर जाता है",
  transparencyWhatLeavesBody:
    "सिर्फ़ ट्रांसक्रिप्ट टेक्स्ट (और क्लाउड आवाज़ चालू हो तो ऑडियो) सर्वर जाता है। नाम, गाँव और मरीज़ का डेटा डिवाइस पर रहता है। सुधार की गिनती सिर्फ़ तब जाती है जब आप साझा चालू करें — बिना नाम के।",
  transparencyFleet: "सभी वर्कर (फ़ेडरेटेड एनालिटिक्स)",
  transparencyFleetBody:
    "सर्वर पर सिर्फ़ बिना नाम की गिनती। तीन से कम डिवाइस पर कुछ प्रकाशित नहीं होता।",
  transparencyDevices: "डिवाइस की संख्या",
  transparencyThreshold: "k सीमा",
  transparencyPublished: "प्रकाशित कुंजियाँ",
  transparencyFleetEmpty: "अभी कोई कुंजी 3 डिवाइस तक नहीं पहुँची।",
  transparencyFleetNote:
    "यह फ़ेडरेटेड लर्निंग नहीं है। कोई मॉडल प्रशिक्षित नहीं होता, सुरक्षित एग्रीगेशन नहीं है।",
  transparencyFleetDown: "फ़ेडरेटेड आँकड़े नहीं मिले।",
  transparencyBenchmarks: "संग्रहीत रिकॉर्ड से बेंचमार्क",
  transparencyBenchmarksBody:
    "ये संख्याएँ इस डेमो के संग्रहीत रिकॉर्ड से लाइव बनती हैं। यह क्लिनिकल सत्यापन नहीं है।",
  transparencyReadbacksPerVisit: "प्रति विज़िट रीड-बैक",
  transparencyAutoAcceptedRate: "अपने आप स्वीकृत",
  transparencyLocal: "इस डिवाइस पर",
  transparencyLocalBody:
    "सुधारों से वर्तनी और नाम याद रहते हैं, अगली बार निकालना बेहतर होता है। आप कभी भी भुला सकते हैं।",
  transparencyFooter: "केवल डेमो डेटा। कोई वास्तविक मरीज़ डेटा नहीं। चिकित्सकीय सलाह नहीं।",
  editField: "बदलें",
  saveEdit: "सहेजें",
  fixTranscript: "ठीक करके दोबारा",
  transcriptLabel: "जो सुना गया",
  cloudSpeech: "क्लाउड आवाज़",
  privacyCloud: "क्लाउड आवाज़ चालू होने पर रिकॉर्डिंग और टेक्स्ट फ़ोन से बाहर जाते हैं। केवल डेमो डेटा।",
  startRecording: "रिकॉर्ड करें",
  stopRecording: "रोकें",
  recording: "रिकॉर्ड हो रहा है…",
  cloudFailed: "क्लाउड आवाज़ नहीं चली। ब्राउज़र वाला आज़माएँ।",
  audioQueueTitle: "फ़ोन पर आवाज़ नोट",
  audioQueueHint:
    "ब्राउज़र सुन नहीं पा रहा? छोटी रिकॉर्डिंग करें। रिकॉर्डिंग तब तक इस फ़ोन पर रहती है जब तक आप उसे delete नहीं करते।",
  audioQueueLocalOnly:
    "रिकॉर्डिंग सिर्फ इस फ़ोन पर रहती है। अपने आप कहीं नहीं जाती। Delete करने पर फ़ोन से हट जाती है।",
  audioQueueEmpty: "अभी कोई रिकॉर्डिंग सेव नहीं है।",
  audioQueueStored: "फ़ोन पर सेव रिकॉर्डिंग",
  audioQueueDeleteHint: "इस रिकॉर्डिंग को इस फ़ोन से हमेशा के लिए delete करें।",
  audioQueueTranscribe: "टेक्स्ट में बदलें",
  audioQueueDelete: "रिकॉर्डिंग delete करें",
  audioQueueNoKey: "अभी रिकॉर्डिंग को टेक्स्ट में बदलना उपलब्ध नहीं है। आप इसे manual review के लिए फ़ोन पर रख सकते हैं।",
  audioQueueConsent:
    "मैं इस रिकॉर्डिंग को टेक्स्ट में बदलने के लिए भेजने की अनुमति देता/देती हूँ। यह अनुमति सिर्फ इस रिकॉर्डिंग के लिए है।",
  audioQueueBusy: "टेक्स्ट में बदल रहा है…",
  audioQueueFailed: "रिकॉर्डिंग टेक्स्ट में नहीं बदल पाई। यह फ़ोन पर सुरक्षित है; दोबारा try करें या delete करें।",
  engineRules: "नियम",
  engineAi: "नियम + AI",
  engineSemantic: "नियम + अर्थ",
  engineSemanticAi: "नियम + अर्थ + AI",
  aiAssistOff: "AI सहायता: कुंजी नहीं है",
  summaryLabel: "सारांश",
  expandRecord: "खोलें",
  collapseRecord: "बंद करें",
  editRecord: "बदलें",
  noSpeechSpoken: "आवाज़ नहीं आ रही है। फ़ोन पास लाकर दोबारा बोलिए।",
  nothingFoundSpoken: "कुछ समझ नहीं आया। दोबारा बोलिए या सैंपल आज़माएँ।",
  recordEditHint: "मान बदलकर सहेजें।",
  trust: "ऑफ़लाइन सुरक्षित · हिंदी · अंग्रेज़ी · हिंग्लिश · सहायता करता है, निदान नहीं",
  language: "भाषा",
  langHindi: "हिंदी",
  langEnglish: "अंग्रेज़ी",
  langHinglish: "हिंग्लिश",
  noise: "शोर",
  quiet: "शांत",
  noisy: "शोर में",
  samples: "सैंपल",
  sampleLabel: "सैंपल बोलें",
  questionLabel: "सवाल",
  assists: "यह सहायता करता है, निदान नहीं।",
  savedPending: "ऑफ़लाइन सुरक्षित, बाद में सिंक होगा",
  online: "ऑनलाइन",
  offline: "ऑफ़लाइन",
  debug: "ट्रांसक्रिप्ट",
  copyJson: "ट्रांसक्रिप्ट JSON कॉपी करें",
  copied: "कॉपी हो गया",
  tabVisit: "विज़िट",
  tabTracker: "ट्रैकर",
  tabRecords: "रिकॉर्ड",
  tabMetrics: "आँकड़े",
  tabUnder: "अंदर की बात",
  tabHelp: "मदद",
  recordsTitle: "रिकॉर्ड",
  recordsCount: "रिकॉर्ड",
  recordsEmpty: "अभी कोई रिकॉर्ड नहीं। एक विज़िट बोलें।",
  pendingLabel: "बाकी",
  syncedLabel: "सिंक हुआ",
  fieldsLabel: "फ़ील्ड",
  readbackLabel: "पूछे गए",
  trendLabel: "पिछली विज़िट से बदलाव",
  correctedLabel: "बदले",
  knownCondition: "पुरानी बीमारी",
  openIssue: "अभी चल रही",
  curedButton: "ठीक हो गया",
  stillButton: "अभी भी है",
  undoLabel: "वापस",
  issueChipsLabel: "पुरानी और अभी चल रही बीमारी",
  sourceLlm: "मॉडल से जाँचा",
  sourceGliner: "सेमांटिक से",
  stillNotice: "अभी भी है — रिकॉर्ड में रहेगा।",
  refresh: "ताज़ा करें",
  trackerTitle: "ट्रैकर",
  trackerHint: "कितने सर्वे हुए, और किसकी अगली विज़िट की तारीख आ रही है।",
  rangeLabel: "कितने दिन",
  range7: "7 दिन",
  range30: "30 दिन",
  rangeThisMonth: "इस महीने",
  trackerCheck: "जाँचें",
  trackerCheckHint: "तारीख़ चुनें, फिर जाँचें दबाएँ।",
  trackerCheckedHint: "गिनती इस चुनी हुई अवधि की है।",
  rangeAll: "सब",
  fromLabel: "से",
  toLabel: "तक",
  rangeInvalid: "तारीख ठीक नहीं — 'से' 'तक' से पहले होनी चाहिए।",
  surveysLabel: "सर्वे",
  patientsLabel: "लोग",
  untrackedLabel: "अगली तारीख नहीं",
  deadlineTitle: "अगली विज़िट की तारीख",
  deadlineHint: "जिनकी अगली विज़िट आने वाली है",
  deadlineEmpty: "इस समय में कोई अगली तारीख नहीं है।",
  statusOverdue: "देर",
  statusToday: "आज",
  statusSoon: "जल्द",
  statusLater: "आगे",
  daysOverdue: "दिन देर",
  dayLeft: "दिन बाकी",
  daysLeft: "दिन बाकी",
  dueOn: "तारीख",
  lastVisitOn: "पिछली विज़िट",
  startVisit: "विज़िट शुरू करें",
  nextSurveyLabel: "अगली सर्वे की तारीख",
  nextSurveyHint: "खाली छोड़ें तो कोई तारीख नहीं।",
  nextSurveyNone: "कोई तारीख नहीं",
  nextSurveySave: "तारीख रखें",
  nextSurveyClear: "तारीख हटाएँ",
  nextSurveyInvalid: "आज या उसके बाद की तारीख चुनें।",
  metricsTitle: "आँकड़े",
  metricsHint: "हर संख्या सहेजे गए रिकॉर्ड से बनी है, किसी काउंटर से नहीं।",
  sessionLabel: "इस डिवाइस पर",
  serverLabel: "सर्वर पर",
  recordsLabel: "रिकॉर्ड",
  autoAcceptedLabel: "अपने आप सही",
  medianLabel: "मध्य समय",
  serverMetricsDown: "सर्वर के आँकड़े नहीं मिले।",
  qualityLabel: "गुणवत्ता जाँच (ऑडिट)",
  qualityEmpty: "अभी कोई ऑडिट नहीं हुआ। 5% स्वीकृत फ़ील्ड यादृच्छिक रूप से जाँचे जाते हैं।",
  qualityEstimate: "छिपी गलती (95% CI)",
  qualitySample: "जाँचे गए फ़ील्ड",
  qualityDrift: "हाल के ऑडिट में पहले से ज़्यादा गलतियाँ मिलीं।",
  learnedLabel: "इस डिवाइस ने क्या सीखा",
  learnedEmpty: "अभी कुछ नहीं सीखा।",
  learnedCountLabel: "पुष्ट नाम, गाँव या वर्तनी",
  forgetLearning: "सीखा हुआ भुला दें",
  shareLabel: "गिनती साझा करें (सिमुलेशन)",
  shareToggle: "बिना नाम की गिनती साझा करें",
  shareHint: "डिफ़ॉल्ट रूप से बंद। चालू करने पर सिर्फ़ गिनती जाती है, नाम नहीं। तीन से कम डिवाइस पर कुछ प्रकाशित नहीं होता। यह फ़ेडरेटेड लर्निंग नहीं है।",
  headline: "बोलें। हम सुनेंगे।",
  subheadline: "विज़िट के बारे में बोलें, हम सिर्फ़ ज़रूरी बात पूछेंगे।",
  mic: "बोलें",
  listening: "सुन रहे हैं",
  listeningHint: "बोलिए, हम सुन रहे हैं।",
  listeningHeardLabel: "अब तक सुना",
  listeningMore: "आप रुककर सोच सकते हैं — 'हो गया' दबाने तक हम सुनते रहेंगे।",
  finishSpeaking: "हो गया",
  cancel: "रुकें",
  reviewTitle: "आपने क्या कहा",
  reviewHint: "सिर्फ़ अनिश्चित बातें जाँची जाएँगी।",
  manualFormOpen: "पूरा फ़ॉर्म",
  manualFormShort: "माइक काम न करे या शोर हो? सारी जानकारी खुद भरें",
  manualFormTitle: "पूरा विज़िट फ़ॉर्म",
  manualFormHint: "स्पीच से मिला डेटा भरा है। बाकी जानकारी खुद लिखें, फिर समीक्षा पर वापस आएँ।",
  manualFormApply: "ये जानकारी इस्तेमाल करें",
  manualFormClose: "समीक्षा पर वापस",
  manualFormBlank: "चुनें",
  manualFormInvalid: "सही जानकारी लिखें",
  manualFormError: "कुछ फ़ील्ड जाँचें।",
  checkTodayTitle: "आज जाँच करें",
  checkTodayHint: "सिर्फ़ इस फ़ोन के स्थानीय रिकॉर्ड से · 2 तक",
  checkTodayHide: "कार्ड छिपाएँ, सिर्फ़ नोटिफ़िकेशन टैब रखें",
  scriptTitle: "ऐसे बोलें",
  scriptHint: "इसी क्रम में बोलने से एक ही बार में सारी जानकारी मिल जाती है",
  scriptOrder: [
    "नाम",
    "गार्जियन",
    "टोला / मोहल्ला",
    "गाँव",
    "फ़ोन",
    "विज़िट का प्रकार",
    "LMP या महीने",
    "BP",
    "वज़न",
    "HB",
    "शुगर",
    "लक्षण",
    "पुरानी बीमारी",
    "ऑपरेशन",
    "दवा",
    "अगली विज़िट",
  ],
  scriptExample:
    "मेरा नाम सुनीता देवी है, गार्जियन रामलाल, टोला नया मोहल्ला, गाँव रामपुर, फ़ोन 9876543210। मेरी उम्र पच्चीस साल है। यह ANC विज़िट है, दो महीने की गर्भवती हूँ, LMP 10 अक्टूबर। मेरा BP 110/70 है, वज़न 52 किलो, HB 11, शुगर 98। दो दिन से बुखार है। थायरॉइड और खून की कमी है। तीन साल पहले ऑपरेशन हुआ था। रोज़ आयरन की गोली और कैल्शियम लेती हूँ। 30 IFA गोली दी गई। अगली विज़िट एक महीने बाद।",
  scriptNote:
    "स्क्रिप्ट याद न रहे तो कोई बात नहीं। जो छूट गया, सिस्टम खुद पूछ लेगा — आप बस बोलती रहिए।",
  scriptTry: "यह उदाहरण बोलें",
  nothingFound: "इस आवाज़ से कोई जानकारी समझ नहीं आई। दोबारा बोलें, या सैंपल आज़माएँ।",
  continueLabel: "आगे बढ़ें",
  confidence: "भरोसा",
  needsCheck: "जाँचना है",
  hearAgain: "दोबारा सुनें",
  whyLabel: "क्यों?",
  skipLabel: "छोड़ें",
  skipReasonLabel: "क्यों नहीं? (कारण लिखें)",
  skipReasonPlaceholder: "जैसे: इस मरीज़ को बीपी नहीं है",
  skipSave: "कारण के साथ छोड़ें",
  yes: "हाँ",
  no: "नहीं",
  answerByVoice: "बोलकर बताएँ",
  answerVoiceFailed: "आवाज़ नहीं आई। फिर बोलें, या नीचे लिखें।",
  askCorrect: "सही मान बोलिए।",
  keypadTitle: "संख्या लिखें",
  keypadHint: "बड़े बटन दबाएँ।",
  submit: "ठीक है",
  back: "वापस",
  dangerTitle: "ध्यान दें",
  dangerSub:
    "खतरे का संकेत हो सकता है। कृपया प्रोटोकॉल के अनुसार रेफ़र करने पर विचार करें।",
  referralTitle: "रेफ़रल",
  referralHelp:
    "प्रोटोकॉल के अनुसार रेफ़र करें। तुरंत मदद चाहिए तो 108 पर कॉल करें (जहाँ उपलब्ध हो)।",
  call108: "108 पर कॉल करें",
  savedTitle: "रिकॉर्ड सुरक्षित हो गया।",
  savedHint: "अगली विज़िट के लिए तैयार।",
  synced: "सर्वर पर पहुँच गया",
  syncNow: "सिंक करें",
  syncing: "सिंक हो रहा है…",
  syncFailed: "सिंक नहीं हुआ, दोबारा कोशिश करें",
  newVisit: "नई विज़िट",
  typeInstead: "लिखकर दें",
  typePlaceholder: "यहाँ लिखें…",
  send: "भेजें",
  retry: "दोबारा",
  micUnsupported: "इस ब्राउज़र में आवाज़ समर्थित नहीं है। सैंपल या टाइपिंग इस्तेमाल करें।",
  micDenied: "माइक्रोफ़ोन बंद है। ब्राउज़र सेटिंग में अनुमति दें।",
  serverDown: "सर्वर से संपर्क नहीं हुआ। सैंपल या टाइपिंग आज़माएँ।",
  processing: "समझ रहे हैं…",
};

const COPY: Record<Lang, Copy> = {
  hinglish: HINGLISH,
  en: ENGLISH,
  hi: HINDI,
};

export function copyFor(lang: Lang): Copy {
  return COPY[lang] ?? HINGLISH;
}

const FIELD_LABELS: Record<string, { hinglish: string; en: string }> = {
  name: { hinglish: "Naam", en: "Name" },
  village: { hinglish: "Gaon", en: "Village" },
  pregnancy_months: { hinglish: "Mahine", en: "Pregnancy (months)" },
  pregnancy_weeks: { hinglish: "Hafte", en: "Pregnancy (weeks)" },
  bp: { hinglish: "BP", en: "Blood pressure" },
  weight_kg: { hinglish: "Vajan (kilo)", en: "Weight (kg)" },
  blood_sugar: { hinglish: "Sugar", en: "Blood sugar" },
  conditions: { hinglish: "Purani bimari", en: "Known conditions" },
  procedures: { hinglish: "Operation", en: "Procedures" },
  medications: { hinglish: "Dawa", en: "Medicines" },
  baby_age_days: { hinglish: "Bachche ki umar (din)", en: "Baby age (days)" },
  symptoms: { hinglish: "Lakshan", en: "Symptoms" },
  next_visit: { hinglish: "Agli visit", en: "Next visit" },
  temp_c: { hinglish: "Bukhar (°C)", en: "Temperature (°C)" },
};

type LabelledField = {
  name: string;
  label_en?: string | null;
  label_hinglish?: string | null;
};

/**
 * Human name for a field. Config-driven measurements carry their labels from the
 * server, so adding a vital is not also a frontend release. Unknown fields fall
 * back to the raw key rather than disappearing.
 */
export function fieldLabel(field: string | LabelledField, lang: Lang): string {
  const name = typeof field === "string" ? field : field.name;
  if (typeof field !== "string") {
    const supplied = lang === "en" ? field.label_en : field.label_hinglish;
    if (supplied) return supplied;
  }
  const entry = FIELD_LABELS[name];
  if (!entry) return name;
  return lang === "en" ? entry.en : entry.hinglish;
}

/** Field labels don't need a third translation; Hindi uses the Hinglish word. */
export function isDevanagari(lang: Lang): boolean {
  return lang === "hi";
}

const CONDITION_LABELS: Record<string, { hinglish: string; en: string }> = {
  diabetes: { hinglish: "Sugar", en: "Diabetes" },
  hypertension: { hinglish: "BP", en: "High blood pressure" },
  thyroid: { hinglish: "Thyroid", en: "Thyroid" },
  stroke: { hinglish: "Lakwa", en: "Stroke" },
  heart_attack: { hinglish: "Dil ka daura", en: "Heart attack" },
  heart_disease: { hinglish: "Dil ki bimari", en: "Heart disease" },
  malaria: { hinglish: "Malaria", en: "Malaria" },
  typhoid: { hinglish: "Typhoid", en: "Typhoid" },
  tuberculosis: { hinglish: "TB", en: "Tuberculosis" },
  asthma: { hinglish: "Dama", en: "Asthma" },
  epilepsy: { hinglish: "Mirgi", en: "Epilepsy" },
  anemia: { hinglish: "Khoon ki kami", en: "Anemia" },
  ckd: { hinglish: "Kidney ki bimari", en: "Kidney disease" },
  arthritis: { hinglish: "Gathiya", en: "Arthritis" },
  cancer: { hinglish: "Cancer", en: "Cancer" },
};

/** Human name for a chronic condition code. Unknown codes stay visible. */
export function conditionLabel(code: string, lang: Lang): string {
  const entry = CONDITION_LABELS[code];
  if (!entry) return code;
  return lang === "en" ? entry.en : entry.hinglish;
}

const ISSUE_LABELS: Record<string, { hinglish: string; en: string }> = {
  fever: { hinglish: "Bukhar", en: "Fever" },
  cough: { hinglish: "Khansi", en: "Cough" },
  diarrhoea: { hinglish: "Dast", en: "Diarrhoea" },
  vomiting: { hinglish: "Ulti", en: "Vomiting" },
  wound_infection: { hinglish: "Ghav ka infection", en: "Wound infection" },
  pain: { hinglish: "Dard", en: "Pain" },
};

/** Human name for an open-issue code. Unknown codes stay visible. */
export function issueLabel(code: string, lang: Lang): string {
  const entry = ISSUE_LABELS[code];
  if (!entry) return code;
  return lang === "en" ? entry.en : entry.hinglish;
}
