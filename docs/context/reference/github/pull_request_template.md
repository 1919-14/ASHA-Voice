## Closes
Closes #<issue number>

## What and why
<one or two sentences>

## How I verified (paste real output, do not summarise from memory)
- [ ] Backend tests: `<command>` -> `<result>`
- [ ] Frontend tests: `<command>` -> `<result>`
- [ ] Lint / build: `<command>` -> `<result>`
- [ ] Docker start (if relevant): `<command>` -> `<result>`

## Acceptance items covered
<list the acceptance items from the issue / phase file and how each was verified>

## Hard-rule checklist (docs/context/00_MASTER_PROMPT.md section 3)
- [ ] App still starts with no keys and no env vars; no network needed at startup or in tests
- [ ] No secrets committed; demo data only
- [ ] `docs/CONTRACT.md` unchanged, or updated together with its tests
- [ ] Diff stays inside this issue's scope (plus docs/TASKS.md, reports, DECISIONS.md)
- [ ] No claims in docs/UI that the code does not support

## UI changes (if any)
Follows `docs/context/17_DESIGN.md`: status is icon + word + colour; contrast and 56px targets checked. Notes or screenshots:

## Self-audit verdict
READY / READY WITH FIXES / NOT READY (explain)

## Risks and follow-ups
<none, or list; open new issues for anything deferred>

## Needs a human?
No / Yes: <what and why> (then label `status:needs-human` and do not merge)
