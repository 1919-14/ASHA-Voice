/**
 * The three demo utterances, copied verbatim from
 * `docs/context/data/sample_utterances.json`.
 *
 * They are shipped as text, not audio: the browser's recogniser is given a real
 * microphone, and these let the flow be driven without speaking.
 */

export interface Sample {
  id: "a" | "b" | "c";
  label: string;
  labelEn: string;
  labelHi: string;
  transcript: string;
}

export const SAMPLES: Sample[] = [
  {
    id: "a",
    label: "Sunita · BP 150/100",
    labelEn: "Sunita · BP 150/100",
    labelHi: "सुनीता · BP 150/100",
    transcript: "Sunita, saat mahine, BP ek sau pachaas by ek sau, sar dard hai, gaon Rampur.",
  },
  {
    id: "b",
    label: "Meena · naya bachcha",
    labelEn: "Meena · newborn",
    labelHi: "मीना · नया बच्चा",
    transcript: "Meena ka bachcha, das din ka, doodh nahi pee raha, bukhar hai.",
  },
  {
    id: "c",
    label: "Kavita · BP 120/80",
    labelEn: "Kavita · BP 120/80",
    labelHi: "कविता · BP 120/80",
    transcript: "Kavita, chhe mahine, BP ek sau bees by assi, weight pachpan kilo.",
  },
];
