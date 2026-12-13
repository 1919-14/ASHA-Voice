/**
 * Lucide icon paths, inline.
 *
 * The project ships no icon library, so these are the Lucide path data drawn as
 * inline SVG — the same approach as `MicIcon`: no icon font, no network request,
 * and `currentColor` so a button controls the colour.
 *
 * Icons: lucide "message-circle-more", "x", "volume-2", "volume-x", "mic", "square".
 */

export type ChatIconName = "chat" | "close" | "volume" | "mute" | "mic" | "stop";

export interface ChatIconProps {
  name: ChatIconName;
  size?: number;
}

export default function ChatIcon({ name, size = 20 }: ChatIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {name === "chat" ? (
        <>
          <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
          <path d="M8 12h.01M12 12h.01M16 12h.01" />
        </>
      ) : null}

      {name === "close" ? (
        <>
          <path d="M18 6 6 18" />
          <path d="m6 6 12 12" />
        </>
      ) : null}

      {name === "volume" ? (
        <>
          <path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5Z" />
          <path d="M16 9a5 5 0 0 1 0 6" />
          <path d="M19.4 18.4a9 9 0 0 0 0-12.8" />
        </>
      ) : null}

      {name === "mute" ? (
        <>
          <path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5Z" />
          <path d="m22 9-6 6" />
          <path d="m16 9 6 6" />
        </>
      ) : null}

      {name === "mic" ? (
        <>
          <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
          <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
          <path d="M12 19v3" />
        </>
      ) : null}

      {name === "stop" ? <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" /> : null}
    </svg>
  );
}
