/** One temperature entry, normalised to Celsius like the API does. */
export interface TemperatureEntry {
  value: number;
  display: string;
}

/**
 * A unitless reading is only guessed when it cannot be the other scale:
 * 90-111 is Fahrenheit ("102" -> 38.9°C), 32-44 is Celsius. Anything else,
 * or an explicit unit that falls outside the plausible range, is rejected
 * rather than silently converted ("120" is not 48.9°C). Mirrors the backend.
 */
export function parseTemperature(raw: string | number): TemperatureEntry | null {
  const text = typeof raw === "number" ? String(raw) : raw.trim();
  const number = typeof raw === "number" ? raw : Number(text.replace(/[^0-9.]/g, ""));
  if (!Number.isFinite(number) || number <= 0) return null;

  // Only letters at the end name the unit: "38.5 C", "120 F", "38.5c".
  const unitMatch = text.toLowerCase().match(/([a-z]+)\s*$/);
  const unit = unitMatch ? unitMatch[1] : "";
  const explicitF = unit === "f" || unit === "fahrenheit";
  const explicitC = unit === "c" || unit === "celsius";

  let celsius: number;
  if (explicitF) {
    celsius = ((number - 32) * 5) / 9;
  } else if (explicitC) {
    celsius = number;
  } else if (number >= 90 && number <= 111) {
    celsius = ((number - 32) * 5) / 9;
  } else {
    celsius = number;
  }

  celsius = Math.round(celsius * 10) / 10;
  if (celsius < 32 || celsius > 44) return null;
  return { value: celsius, display: `${celsius}°C` };
}
