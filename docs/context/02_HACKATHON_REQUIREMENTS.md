# 02. Hackathon Round 2 requirements (official) and how we meet each

Source: the Round 2 build requirements on the hackathon dashboard (screenshots shared 27-28 Nov 2026).

## 1. The brief
- Build a **working voice-first prototype for India**. **One core flow that works end to end. Not a full product.**
- The main task in the product is done by speaking: something people in India do today by typing, tapping or filling forms, made to work by voice.
- Choose one theme and a real problem within it. May extend the Round 1 idea. Our theme: **Healthcare access**.

## 2. What must be submitted (one submission per team, once, by Mon 30 Nov, 11:59 pm)
1. **Code on GitHub**
   - Public project.
   - A Docker setup file `docker-compose.yml` so the app starts with one command.
   - The app must start and show its main screen **without any secret keys** (for example OpenAI or Google keys). Keys are not added for us. A feature that needs a key may show "key not set".
   - Code written during the hackathon, about **300 lines or more**. A starter template with small changes will not pass.
2. **YouTube demo**: public or unlisted, **3 minutes or less**, showing the product working.
3. **Pitch deck (PDF)**: they read the words, not pictures, so key points must be text. Cover: (1) problem and solution; (2) who it is for and how many users there could be; (3) what it depends on (voice tools, AI models, other services) and what happens if they get costly or stop working; (4) launch plan: how to reach first users and grow.
4. **Live link (optional)**: small bonus if it works; never counts against us; we host it ourselves.

Tip from the organisers: ask a friend to download the code from GitHub and start it; if it works for them it will work for the judges.

## 3. Timeline
27 Nov Round 2 opens; **30 Nov 11:59 pm build submission closes**; 2 Dec shortlist; 13 Dec finale on campus (shortlisted teams build and demo in person).

## 4. Requirement to design to verification
| Requirement | Our design | How to verify |
|---|---|---|
| Public repo | GitHub public from day one | Open repo logged out |
| One-command start | `docker compose up --build` (api + web) | `scripts/clean_start_test.sh` on a fresh clone |
| No keys | Browser speech engine + rule-based engine; no LLM on default path | Start with zero env vars; grep for key usage |
| 300+ own lines | Backend engine, frontend, eval | `cloc` or `wc -l` on our source dirs |
| Main task done by voice | Speak visit; voice read-back; voice correction | Demo video; manual run on Chrome |
| Works end to end | Capture, extract, verify, danger check, save, sync, metrics | Phase 3 and 4 gates |
| Video <= 3 min | Script in `12_DELIVERABLES_VIDEO_DECK.md` | Timer |
| Deck text-readable | PDF with real text, four required points | `pdftotext` shows all four sections |
| Dependencies and failure plan | Dependency table with fallbacks | Deck section 3 |
| Launch plan | First ten ASHAs via ANM/health centre; NGOs; state health mission | Deck section 4 |

## 5. Judging (not published to us)
Assume reviewers check: it starts; it works by voice end to end; the problem is real and the user is specific; honesty about dependencies; a credible launch plan; clarity of the demo. Optimise for those.
