# 05. Tech stack, constraints and forbidden choices

Versions: pin exact versions after resolving them at install time, and commit lockfiles. Verify that each version actually exists before pinning (do not guess version numbers).

## 1. Chosen stack
| Area | Choice | Why |
|---|---|---|
| Backend language | Python 3.11 | Our stack, fast iteration |
| API | FastAPI + uvicorn, pydantic v2 | Typed, auto-validation, simple |
| Fuzzy matching | rapidfuzz | Pure pip, fast, no keys |
| Storage | sqlite3 (stdlib) | Zero setup |
| Backend tests | pytest, httpx (TestClient) | Standard |
| Lint | ruff | Fast |
| Frontend | React 18 + TypeScript (strict) + Vite | Fast build, typed |
| Frontend tests | vitest, @testing-library/react, fake-indexeddb | Standard |
| Local storage | idb (IndexedDB wrapper) | Small, reliable |
| Styling | Plain CSS with variables per `17_DESIGN.md` (tokens, no Tailwind) | No config risk |
| Fonts | `@fontsource/inter` and `@fontsource/noto-sans-devanagari`, bundled at build time | No runtime CDN; Devanagari support |
| Speech in | Web Speech API (SpeechRecognition / webkitSpeechRecognition) | No keys |
| Speech out | speechSynthesis | No keys |
| Serving | nginx:alpine | Static serving and /api proxy |
| Orchestration | Docker Compose v2 | Hackathon requirement |

## 2. Constraints
- Start with no keys, no env vars, no startup network calls, no model downloads.
- Chrome recommended; other browsers must degrade gracefully to typed and sample input.
- `localhost` counts as a secure context, so the speech APIs work at `http://localhost:8080`.
- Keep the Docker image builds reproducible: lockfiles committed, base images pinned to a major.minor tag.

## 3. Forbidden or restricted
- Any feature required to start that needs a key or a paid service.
- A hosted LLM or model download on the default path (optional off-by-default hooks are allowed only if they never affect startup or tests).
- Heavy frameworks added without need (Redux, Next.js, component kits, ORMs).
- Storing identity numbers, real names of real patients, or any real personal data.
- Telemetry or analytics.

## 4. Optional stretch components (only after the cut-list priorities are done)
- faster-whisper ASR service behind a Docker profile (`docker compose --profile asr up`), never required.
- Simple service worker for app-shell caching (keep IndexedDB queue even if the worker is dropped).
- Live link hosting (static frontend plus backend on a free host) if time allows.

## 5. Wispr Flow
Used by humans as a build tool (dictating prompts, code, docs) and as a baseline for evaluation. Not a runtime dependency. Do not add any Wispr API dependency.
