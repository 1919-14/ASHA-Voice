export interface MicIconProps {
  size?: number;
}

/** Inline SVG: no icon font, no network request. */
export default function MicIcon({ size = 48 }: MicIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      fill="none"
    >
      <rect x="9" y="2" width="6" height="11" rx="3" fill="currentColor" />
      <path
        d="M5 11a7 7 0 0014 0"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path d="M12 18v4M8.5 22h7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
