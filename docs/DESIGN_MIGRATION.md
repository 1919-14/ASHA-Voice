# Design migration: Fluid Signal → Neumorphism (Soft UI)

The first UI was a dark, high-contrast "Fluid Signal" theme. Team feedback before the
Round 2 submission was that it did not read as clean or appealing enough, and that the
chrome took space the visit needed. This document records what replaced it, what was
measured, and what deliberately did not change.

`docs/context/17_DESIGN.md` is the original brief for the dark theme and is left
untouched as history. This file supersedes it.

## The system

- **One surface.** `#E0E5EC` everywhere, including cards and controls. No white panels,
  no borders. Depth comes from two opposing shadows: white at `rgba(255,255,255,0.55)`
  top-left, cool blue-grey at `rgba(163,177,198,0.6)` bottom-right.
- **Two states of depth.** Raised (extruded, `--lift`) for things you press; inset
  (`--press`, `--press-deep`) for tracks, inputs and wells.
- **Shape.** 32px for containers, 24px for inner cards, 16px for controls, pills for
  chips and the tab rail.
- **Type.** Plus Jakarta Sans (600/700/800) for display, DM Sans (400/500/700) for body,
  Noto Sans Devanagari kept for Hindi. All three are bundled by Vite through
  `@fontsource`, so the app still fetches no fonts at runtime.
- **Motion.** 300ms `cubic-bezier(0.22, 1, 0.36, 1)`; buttons lift 1px on hover and press
  1px on active; the mic well floats slowly; everything stops under
  `prefers-reduced-motion`.

## Layout changes

- The tab rail moved from a bottom bar into a **sticky header** beside the brand, as a
  recessed track with a raised active tab.
- Home is now **two surfaces on desktop**: a hero card with the mic in a concentric
  well, and a control panel holding language, noise, samples, typing and status. On
  mobile they stack, hero first.
- Every other screen keeps its DOM and semantics and gains the new surface: review cards,
  verify question in an inset well, keypad keys raised, records and metric tiles as soft
  cards, danger card in a tinted well.

## Contrast, measured not assumed

The design brief states muted text at 4.6:1 and status green at AA. Measured against
`#E0E5EC`, both were below that, so the tokens were darkened until they passed. Actual
values, computed from the shipped hex codes:

| Pair | Ratio | Result |
|---|---|---|
| `--ink` `#3D4852` on surface | 7.38:1 | AAA |
| `--ink-muted` `#5B6473` on surface | 4.72:1 | AA |
| white on `--accent-strong` `#5750D8` | 5.93:1 | AA |
| `--accent` `#6C63FF` ring on surface | 3.41:1 | AA non-text (focus ring) |
| `--status-green` `#176B50` on surface | 5.10:1 | AA |
| `--status-amber` `#8A5A00` on surface | 4.68:1 | AA |
| `--status-red` `#B23B3B` on surface | 4.63:1 | AA |
| green / amber / red on their own tints | 5.24 / 4.88 / 4.56:1 | AA |
| `--danger-ink` `#8F2F2F` on danger tint | 6.11:1 | AA |
| `--ink` on danger tint | 7.11:1 | AAA |

The filled accent button uses `--accent-strong` rather than the brief's `#6C63FF`:
white on `#6C63FF` measures 4.40:1, just under AA for normal text. `#6C63FF` is still the
focus-ring colour.

## Accessibility held constant

- Status is still **icon + word + colour**; a greyscale screenshot still reads.
- Focus: a 2px accent ring with 3px offset on every interactive element.
- Targets: 56px for primary controls, 44px minimum for compact pills, keypad keys and
  tab buttons.
- No meaning is carried by shadow alone; raised/pressed is always paired with
  `aria-pressed` or `aria-current`.

## Verified

- `npx tsc --noEmit`, `eslint .`, `npm run build` clean.
- `npm test`: 122 passed, unchanged — the migration did not alter behaviour.
- `node scripts/browser_check.mjs layout`: no horizontal overflow at 360px, mic and
  headline measured inside the viewport.
- `node scripts/browser_check.mjs samples`: the three samples still extract, read back
  only the uncertain fields, raise the danger rule where expected, and save.
- `node scripts/browser_check.mjs library`: the Records and Metrics tabs still open from
  the new header rail.

Not verified: a human's visual judgement on a real phone, and the Hindi screens at
length (the Devanagari font stack is unchanged, but leading in the new display sizes has
not been eyeballed). These are listed in `docs/HUMAN_TASKS.md` territory.
