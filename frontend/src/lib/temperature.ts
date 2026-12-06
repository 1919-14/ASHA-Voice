/** One temperature entry, normalised to Celsius like the API does. */
export interface TemperatureEntry {
  value: number;
  display: string;
}

/**
 * Typed or keypad temperatures above 45 are treated as Fahrenheit, matching the
 * backend rule. "102" becomes 38.9°C, not an impossible 102°C.
 */
export function parseTemperature(raw: string | number): TemperatureEntry | null {
  const number = typeof raw === "number" ? raw : Number(raw.replace(/[^0-9.]/g, ""));
  if (!Number.isFinite(number) || number <= 0) return null;
  const celsius =
    number > 45 && number <= 120 ? Math.round(((number - 32) * 5) / 9 * 10) / 10 : number;
  return { value: celsius, display: `${celsius}°C` };
}
