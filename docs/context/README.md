# ASHA-Voice: context folder for the coding agent

This folder is the complete brief for building **ASHA-Voice**, the Team TALQ entry for the Scaler x Wispr Flow hackathon "India Runs on Voice" (Round 2 build).

**Build deadline: Monday 30 Nov 2026, 11:59 pm IST. One submission only.** Today when this was written: Saturday 28 Nov 2026. The schedule is tight on purpose; see `09_IMPLEMENTATION_PLAN.md`.

## How to use this folder
1. Copy the whole folder into the repository root as `docs/context/` (or keep it next to the repo).
2. Give the coding agent the text of `00_MASTER_PROMPT.md` as its instruction.
3. The agent reads the files in the order below, builds phase by phase, ticks boxes in `10_TASKS_MASTER.md`, and writes reports and questions into `docs/`.
4. Humans handle the items in `15_HUMAN_TASKS.md` (things an agent cannot do: real microphone tests, recording the demo, YouTube upload, submitting the form).

## Reading order
| # | File | What it is |
|---|------|-----------|
| 00 | `00_MASTER_PROMPT.md` | The final instruction for the agent (what, how, iterate until done) |
| 01 | `01_PROJECT_CONTEXT.md` | What we build, why, for whom, what already exists, what we promised in Round 1 |
| 02 | `02_HACKATHON_REQUIREMENTS.md` | The official Round 2 rules and how our design meets each |
| 03 | `03_TARGET_FINAL_STATE.md` | The finished product and the acceptance criteria (AC list) |
| 04 | `04_ARCHITECTURE.md` | Layers, data flow, key design decisions |
| 05 | `05_TECH_STACK.md` | Chosen stack, constraints, what is forbidden |
| 06 | `06_API_CONTRACT.md` | Exact API shapes (source of truth) |
| 07 | `07_ENGINE_SPEC.md` | Normaliser, extractor, confidence, rules, planner, dialogue, UX strings |
| 08 | `08_DOCKER_AND_INFRA.md` | Docker, compose, nginx, clean-start test |
| 09 | `09_IMPLEMENTATION_PLAN.md` | Detailed plan, work breakdown, schedule |
| 10 | `10_TASKS_MASTER.md` | The top checklist (phases, tests, Docker, deliverables) |
| 11 | `11_EVALUATION_SPEC.md` | How we produce honest numbers |
| 12 | `12_DELIVERABLES_VIDEO_DECK.md` | Demo video script, deck outline, repo checklist |
| 13 | `13_AUTONOMY_AND_DECISIONS.md` | What the agent may decide, how to propose improvements |
| 14 | `14_RISKS_AND_CUT_LIST.md` | Risks, fallbacks, what to cut first |
| 15 | `15_HUMAN_TASKS.md` | What the humans must do |
| 16 | `16_REVIEW_PROTOCOL.md` | What to send for external review, red flags, audit prompt |
| 17 | `17_DESIGN.md` | Visual design system (Fluid Signal) with accessibility rules and checks |
| 18 | `18_GITHUB_WORKFLOW.md` | Step 0 GitHub bootstrap with `gh`: issues, branches, PRs, CI, auto-merge, recovery |
| - | `phases/PHASE_0.md` ... `PHASE_7.md` | Per-phase goals, task lists, acceptance, tests |
| - | `data/` | Seed data (numbers, symptoms, rules, sample utterances) |
| - | `reference/` | Reference Docker, nginx and script files to adapt; `reference/github/` holds the CI workflow, PR and issue templates and the bootstrap script |

## GitHub repo metadata
- **Name:** `asha-voice`
- **Description:** Voice-first health records for India's ASHA workers. Speak a home visit, hear back only the uncertain fields, correct by voice. Confidence-gated read-back; Hindi, English and Hinglish. Built for Scaler x Wispr Flow "India Runs on Voice".
- **Topics:** `voice` `speech-recognition` `healthcare` `india` `hinglish` `accessibility` `fastapi` `react` `docker` `hackathon`

## Honesty rules (apply everywhere)
- Nothing here has been built or measured yet. No result may be claimed unless the repo's own code produced it.
- Source facts about other products came from web searches on 23-24 Nov 2026; items marked "to validate" are unverified.
