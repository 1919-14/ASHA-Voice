# 17. Design system: "Fluid Signal" (adapted from Hyper-Saturated Fluid)

## 1. Verdict
The supplied style fits ASHA-Voice well with a few important adjustments. It gives us a bold, memorable look for the demo, and its core (huge type, one shout colour on a black void, big pill controls) happens to suit our user: low literacy, one big action, high contrast. Where the original conflicts with accessibility, performance or our hackathon rules, **the rules below override the original**.

### What we keep
- One shout colour (Cyber Yellow `#FDE047`) on a deep black void (`#0A0A0A`), flat with no gradients on the yellow.
- Massive left-aligned headline, organic asymmetrical bottom curve on the hero, pill shapes, extreme radii.
- Frosted-glass cards for data (record card, metrics tiles).
- Elastic entrance motion, subtle float on decorative glass, squish on press.

### What we change, and why
| Original | Change | Reason |
|---|---|---|
| Premium fintech vibe, "Add Money" pills | Calm, respectful, trustworthy health-worker tone; no money language | Wrong domain; health tool must feel safe |
| Body text-sm (14px), labels 10px | Body 16px minimum, labels 12px minimum | Low-literacy, outdoor phone use, accessibility |
| Google Fonts "Inter" loaded from CDN | Self-host fonts via `@fontsource/*` bundled at build time; add a Devanagari font | Hackathon rule: no network needed at runtime; Inter has no Devanagari glyphs |
| Tailwind utility classes | Plain CSS variables and classes | Matches our stack (`05_TECH_STACK.md`) |
| Yellow doubles as accent everywhere | Yellow is brand chrome only; status colours are separate and never yellow | Our amber status would clash with the brand yellow |
| Heavy backdrop blur everywhere | Blur on at most 3 elements per screen, with a solid fallback | Mid-range Android performance |
| Complex clip-path waves | CSS border radii (and at most one simple SVG wave) | Performance and robustness |
| Partner logo ticker in the void | A text "trust row": Works offline for saving, Hindi, English, Hinglish, Assists never diagnoses | We have no partners to show and must not imply any |
| Motion everywhere | All motion respects `prefers-reduced-motion`; state is never conveyed by motion alone | Accessibility |

## 2. Tokens (put in `frontend/src/styles/tokens.css`)
```css
:root {
  /* brand */
  --shout: #FDE047;          /* Cyber Yellow: hero, primary pill buttons, mic button */
  --void: #0A0A0A;           /* Deep Onyx: app background for dark screens */
  --surface: #171717;        /* Charcoal: panels */
  --line: #262626;           /* Deep Gray: dividers, inner UI */
  --white: #FFFFFF;
  --on-shout: #000000;       /* text on yellow is always black */

  /* semantic status (never yellow; always paired with an icon and a word) */
  --status-green: #4ADE80;   /* sure */
  --status-orange: #FB923C;  /* check this (the "amber" status) */
  --status-red: #F87171;     /* probably wrong */
  --danger-bg: #B91C1C;      /* danger banner, white text */

  /* glass */
  --glass-bg: rgba(255,255,255,0.10);
  --glass-border: rgba(255,255,255,0.20);
  --glass-fallback: rgba(23,23,23,0.94);

  /* shape */
  --radius-pill: 999px;
  --radius-glass: 32px;
  --radius-hero-bl: 40px;
  --radius-hero-br: 120px;   /* scale down on small screens: 28px / 72px */

  /* type */
  --font-ui: "Inter", "Noto Sans Devanagari", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --fs-hero: clamp(44px, 12vw, 96px);
  --fs-sub: 20px;
  --fs-body: 16px;
  --fs-label: 12px;
  --tap-min: 56px;

  /* motion */
  --ease-liquid: cubic-bezier(0.22, 1, 0.36, 1);
}
```
Status naming for the three states (the API uses `green | amber | red`): show **"Pakka / Sure"** with a check icon (green), **"Check karein / Check"** with a question icon (orange), **"Galat? / Wrong?"** with an alert icon (red). Colour is never the only signal: icon, word and position all carry the state.

## 3. Typography
- Latin: **Inter** (`@fontsource/inter`), weights 400, 500, 700 only. Devanagari: **Noto Sans Devanagari** (`@fontsource/noto-sans-devanagari`), same weights. Both bundled by the build; verify that fonts still render with the network turned off.
- Hierarchy: hero `var(--fs-hero)` bold, tracking tight, line-height 1.0 (Devanagari needs line-height 1.4 or more, so set it per script via `:lang(hi)`); sub-header 20px medium at 80 percent opacity; body 16px with leading-relaxed; labels 12px, uppercase for Latin only (never force uppercase on Hindi).
- No text below 12px anywhere. Support text zoom to 200 percent without clipping.

## 4. Shapes and surfaces
- Hero (Home): yellow block with `border-bottom-left-radius: var(--radius-hero-bl)` and `border-bottom-right-radius: var(--radius-hero-br)`; on screens under 400px use 28px and 72px. Content left-aligned, black text.
- Void sections: `--void` background with `--surface` panels and `--line` dividers.
- Glass card: `background: var(--glass-bg); backdrop-filter: blur(24px); border: 1px solid var(--glass-border); border-radius: var(--radius-glass); box-shadow: 0 20px 60px rgba(0,0,0,0.45)`. Wrap in `@supports not (backdrop-filter: blur(1px))` to use `--glass-fallback`. Use blur on at most 3 elements per screen.
- Buttons: pills (`--radius-pill`), minimum height 56px. Solid: black on yellow or yellow on black with black text. Outline: 2px border at 20 percent. Hover scale 1.05 (desktop only), press scale 0.95.

## 5. Screens
| Screen | Layout |
|---|---|
| **Home** | Yellow hero (top, ~55 percent): small pill "Demo only. Not medical advice."; huge headline "Bolo. Hum sunenge." (English toggle: "Speak. We listen."); a giant circular mic button (about 160px, black icon on a frosted-glass ring over yellow) with the label "Bolo / Speak". Void section below: language toggle (3 pills), Quiet/Noisy toggle, three sample chips, online/offline chip, trust row. |
| **Listening** | Void background; pulsing yellow ring around the mic; live transcript in large white text; cancel pill. |
| **Review** | Void background; a glass card per field: label, value (large), status badge with icon and word, confidence as a small bar. Primary pill "Aage badhein / Continue" in yellow. |
| **Verify** | Void background; the question in very large white text; speaker pill; two giant pills "Haan" (yellow) and "Nahi" (outline); mic pill to answer by voice; after two unclear answers, the keypad (big pill keys). |
| **Danger** | Solid `--danger-bg` banner with white text, alert icon and the spoken message; below it, "This assists and does not diagnose." Never styled in yellow. |
| **Saved** | Yellow screen, big check, "Record save ho gaya" and "Offline saved, will sync later" pill if pending. |
| **Records / Metrics** | Void background; list rows and metric tiles as glass cards (counts computed from stored records). |

## 6. Motion
- Entrance: translate-up with `--ease-liquid`, 400ms. Decorative glass float: at most 6px, 8s, not on interactive cards. Listening: pulsing ring. Button press: scale 0.95.
- Under `prefers-reduced-motion: reduce`, turn off float and entrance animations and keep a static listening indicator (ring plus the word "Sun raha hoon / Listening").

## 7. Accessibility and performance (override the original style)
- Contrast: body text 4.5:1 or more, large text 3:1 or more. Black on `--shout` is fine; white on yellow is forbidden. Danger banner: white on `#B91C1C`.
- Never place status badges on the yellow; keep them on dark cards.
- Touch targets 56px or more with 8px or more spacing; visible 3px focus ring (white on void, black on yellow); `aria-live="polite"` for status changes and `assertive` for danger; labels on all icon buttons.
- Layout works at 360px width; no horizontal scroll.
- Performance: CSS only, no images beyond inline SVG icons, fonts limited to the weights above, blur limited as stated, no layout thrash from animation. Test on a real mid-range Android phone.
- No external requests for fonts, icons or images at runtime.

## 8. Copy and tone
Calm and respectful, short Hinglish sentences, first-person plural avoided, no money or "premium" language, no blame ("Awaaz saaf nahi aayi" blames the audio, not the user). Required strings are in `07_ENGINE_SPEC.md` section 8.

## 9. Implementation notes
- Files: `frontend/src/styles/tokens.css`, `base.css`, `components.css`; import fonts in `main.tsx`.
- Use semantic HTML (`button`, `main`, `section`, `h1`), real focus handling, and CSS classes per component (`.pill`, `.glass`, `.hero`, `.badge`, `.keypad`).
- Keep the design consistent but cheap: if time is short, ship tokens, hero, mic button, glass cards and status badges first; drop float animations and the SVG wave first.

## 10. Design acceptance checks (see AC Q6)
- [ ] DS1 Home at 360px shows hero, headline, giant mic button and demo banner without scrolling the mic off screen.
- [ ] DS2 All text meets the contrast rules; a contrast check is recorded in the Phase 3 report.
- [ ] DS3 Status is conveyed by icon and word as well as colour (verified with a greyscale screenshot).
- [ ] DS4 Fonts render (including Devanagari) with the network off after the first build.
- [ ] DS5 `prefers-reduced-motion` removes decorative animation.
- [ ] DS6 No more than 3 blurred elements per screen; solid fallback works when `backdrop-filter` is unsupported.
- [ ] DS7 Danger banner is red with white text and never yellow.
