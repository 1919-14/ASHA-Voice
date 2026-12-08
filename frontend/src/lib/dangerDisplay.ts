import type { DangerAlert, Lang } from "../api/types";

/**
 * Several rules can match one note and share the same contract sentence. The
 * danger screen shows that sentence once, while keeping every distinct message
 * and the union of matched fields. An alert always wins over a note.
 */
export function uniqueDangerAlerts(
  alerts: readonly DangerAlert[],
  lang: Lang,
): DangerAlert[] {
  const byMessage = new Map<string, DangerAlert>();
  for (const alert of alerts) {
    const message = (lang === "en" ? alert.message_en : alert.message_hinglish).trim();
    if (!message) continue;
    const existing = byMessage.get(message);
    if (!existing) {
      byMessage.set(message, {
        ...alert,
        message_hinglish: alert.message_hinglish.trim(),
        message_en: alert.message_en.trim(),
        matched_fields: [...alert.matched_fields],
      });
      continue;
    }
    byMessage.set(message, {
      ...existing,
      matched_fields: [
        ...new Set([...existing.matched_fields, ...alert.matched_fields]),
      ],
      severity:
        existing.severity === "note" && alert.severity === "note" ? "note" : "alert",
    });
  }
  return [...byMessage.values()];
}

/** Old payloads have no severity and are emergency alerts, not notes. */
export function isEmergencyAlert(alert: DangerAlert): boolean {
  return (alert.severity ?? "alert") === "alert";
}
