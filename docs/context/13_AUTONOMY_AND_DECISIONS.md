# 13. Autonomy, decisions and improvements

## 1. Principle
The agent owns engineering decisions. The humans own scope, claims and submission. When unsure, choose the simplest option that satisfies the acceptance criteria, log it, and continue.

## 2. The agent may decide freely (log in `docs/DECISIONS.md`)
- Library versions (verified to exist), file organisation inside the planned layout, naming, test structure.
- Normaliser and extractor patterns, extra synonyms, extra tests.
- UX details: layout, colours, microcopy that keeps the required strings, animations kept minimal.
- Performance, robustness and accessibility improvements.
- Tuning confidence weights and thresholds (dev split only).

## 3. The agent must NOT decide alone (write to `docs/QUESTIONS.md` and use the safest assumption)
- Changing the API contract shape (allowed only by updating `docs/CONTRACT.md` and tests together).
- Adding any dependency that needs keys, accounts, paid services or network at startup.
- Changing the product claim, the read-back cap (4), or the danger wording.
- Adding clinical rules beyond the illustrative seed without flagging them unreviewed.

## 4. Improvement protocol
1. Core first: every AC on the tiny core must be met before any improvement.
2. Propose in `docs/DECISIONS.md`: what, why, cost in hours, risk, constraint check.
3. Implement only if it fits time, passes the constraints, and has tests.
4. Order of preference: (a) fix correctness bugs; (b) failure-path clarity; (c) accessibility; (d) normaliser coverage on real transcripts; (e) evaluation clarity; (f) polish.

## 5. Forbidden
Keys or env required to start; hosted-LLM dependence in the default path; model downloads on the default path; real personal data; telemetry; heavy frameworks without need; scope growth (accounts, extra dashboards, many languages) before the core is solid; fabricated metrics or claims.

## 6. Decision log format
```
## D-0NN: <title>
- Date/phase:
- Context:
- Options considered:
- Decision:
- Why:
- Consequences / follow-ups:
```
