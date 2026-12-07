# OPEN phase report

Generated on 2026-12-07 on branch `feat/cured-tick` (after `finale` included
`ba8d70b` and `a9813a1`). Every block below is the real output of the command above
it, run from the repository root on this machine.

The three changes are tracked as #237 (OPEN-3), #238 (OPEN-1) and #239 (OPEN-2). None
of them diagnoses anything, and none needs an API key.

## OPEN-3 — an impossible temperature is red, not converted

### Before

`git show 161a1fa:backend/app/nlp/measurements.py` (the commit before the fix):

```
unit. Temperature is stored in Celsius: an explicit Fahrenheit unit, or a value above
45 with no unit, is converted and noted, so "fever 120 degree" becomes 48.9 C and is
            if spoken_unit in {"f", "fahrenheit"} or (
                not spoken_unit and 45 < value <= 120
                notes.append("temperature_from_fahrenheit")
```

`git show 161a1fa:backend/tests/test_measurements.py`:

```
    assert fields["temp_c"].value == 48.9
    assert fields["temp_c"].display == "48.9°C"
```

So a spoken `120` was read as 120 °F and became a survivable 48.9 °C.

### After

`$ python <evidence script>` (calls `MeasurementSpec.convert` then `plausible`):

```
== OPEN-3: temperature plausibility ==
  unitless='120' unit='' -> 120 C -> RED / ask again
  unitless='98.6' unit='' -> 37 C -> plausible
  unitless='37' unit='' -> 37 C -> plausible
  unitless='120' unit='F' -> 48.9 C -> RED / ask again
  unitless='37' unit='C' -> 37 C -> plausible
```

A unitless value is converted to Fahrenheit only inside 90–111, read as Celsius only
inside 32–44, and rejected otherwise. The plausible range is 32–44 °C. The browser
mirror in `frontend/src/lib/temperature.ts` follows the same rule.

## OPEN-1 — a fever survives to the next visit, and expires

### Before

`git grep -n "open_issues" ba8d70b -- backend/app frontend/src` printed nothing. A
fever reported on one visit left no state for the next visit.

### After

`$ python <evidence script>` (the real `extract_response`):

```
== OPEN-1: a fever survives to the next visit ==
  visit 1 (no prior):
    open_issues = ['fever']
    follow-ups  = []
  visit 2 (prior fever, no temperature):
    follow-ups  = ['temp_c']
    prompt      = Pichhli visit ka bukhar kaisa hai? Temperature kitna tha?
  visit 3 (says it is over):
    open_issues = []
    resolved    = ['fever']
```

At most two follow-ups are planned, oldest issue first. They sit below any red field
and above the generic missing asks, inside the existing cap of four. A follow-up is
skippable only with a reason, and prior state is ignored unless name and village match.
Open issues are an additive `prior.open_issues` / `meta.open_issues` list and never
enter the chronic condition profile, which amends D-028 (new D-038).

## OPEN-2 — one large tap cures, and ten seconds undo it

### Before

`git ls-tree --name-only a9813a1 frontend/src/components/` listed no `IssueChips.tsx`,
and `git grep -n "Theek ho gaya\|Abhi bhi hai" a9813a1 -- frontend/src` printed
nothing. Curing meant saying the right phrase in a later note.

### After

`cd frontend && npx vitest run src/lib/temperature.test.ts src/components/IssueChips.test.tsx src/state/visitMachine.test.ts src/lib/storage.test.ts`:

```
 ✓ src/lib/temperature.test.ts (6 tests) 3ms
 ✓ src/lib/storage.test.ts (2 tests) 3ms
 ✓ src/state/visitMachine.test.ts (56 tests) 11ms
 ✓ src/components/IssueChips.test.tsx (6 tests) 296ms

 Test Files  4 passed (4)
      Tests  70 passed (70)
```

The chip tests assert the two labels (`Purani bimari`, `Abhi chal rahi`), the two
buttons (`Theek ho gaya`, `Abhi bhi hai`), an icon in each button, an accessible name
that includes the condition, the Hindi copy, and that the undo stays visible even
after the last chip is cured. The buttons use `--tap-min` (56 px) and pair colour with
an icon and a word, so colour is never the only signal. A cure writes the device copy
first and `PUT /api/records/{id}` accepts the updated lists, so it works offline and
syncs later.

## Focused backend tests

`$ pytest backend/tests/test_measurements.py backend/tests/test_open_issues.py backend/tests/test_records.py -q`:

```
50 passed, 1 warning in 1.88s
```

`test_records.py` covers the additive `open_issues` round trip and the `PUT` that
cures a condition or an issue; an omitted list is left unchanged.

## Full checks

`$ python -m pytest backend -q`:

```
817 passed, 1 skipped, 1 warning in 7.01s
```

`$ python -m ruff check backend`:

```
All checks passed!
```

`$ cd frontend && npm run lint`:

```
> asha-voice-frontend@0.1.0 lint
> eslint .
```

`$ cd frontend && npm test` (summary):

```
 Test Files  19 passed (19)
      Tests  195 passed (195)
```

`$ cd frontend && npm run build` (summary):

```
✓ built in 1.59s
```

## Container and clean-start check

`$ bash scripts/clean_start_test.sh` (real tail; the script builds with
`docker compose up --build -d`, waits for the API healthcheck, checks the proxied API
and the home page, then tears the stack down):

```
 Container asha-voice-api-1 Healthy
 Container asha-voice-web-1 Started
== waiting for the api healthcheck ==
== GET /api/health through nginx on port 8080 ==
   {"status":"ok","version":"0.1.0"}
   health body matches the contract exactly
== GET / serves the app ==
   home page contains ASHA-Voice

App was reachable at http://localhost:8080 with zero configuration.
CLEAN_START_OK
```

Exit status: `0`.

## Limits

- The open-issue triggers and resolve phrases are linguistic, but which follow-up
  fields are asked is a clinical choice. `docs/HUMAN_TASKS.md` H-3b asks a clinician to
  review `backend/app/data/open_issues.json`; the app recalls what the worker already
  said and does not diagnose.
- The temperature bounds (32–44 °C, 90–111 °F) are plausibility bounds, not a diagnosis
  and not a replacement for a real reading.
- No human speech recording was measured in this phase. The claims above are about
  behaviour and tests, not recognition accuracy.
