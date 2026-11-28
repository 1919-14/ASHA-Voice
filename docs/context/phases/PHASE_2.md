# PHASE 2: Confidence, rules, planner, answer classifier, endpoints (about 3 h)

**Goal:** complete the backend engine and expose it exactly as in the contract.
**Inputs:** `06_API_CONTRACT.md`, `07_ENGINE_SPEC.md` sections 3 to 6, `data/plausibility_seed.json`, `data/danger_rules_seed.json`.

## Tasks
- [ ] T2.1 `engine/confidence.py` with one config file for weights and thresholds; `noise_level=high` raises green to 0.92; invalid values always red; BP and dates never green below 0.85.
- [ ] T2.2 `engine/rules.py`: plausibility and danger rules loaded from JSON; surface `reviewed_by_clinician`.
- [ ] T2.3 `engine/planner.py`: non-green only, ordered by risk then lowest confidence, cap 4, prompts from templates (Hinglish and English).
- [ ] T2.4 `engine/answer.py`: confirm, reject, correct, unclear; reuse the number parser.
- [ ] T2.5 Endpoints `POST /api/extract` and `POST /api/answer` per contract; 422 on bad input; never 500 on user input.
- [ ] T2.6 Tests: at least 40 cases plus API tests (httpx) using samples a, b, c. Must prove: invalid BP is red and read back first; at most 4 read-backs; noisy mode increases read-backs; green fields never in the plan; danger alerts fire for a and b but not c.

## Acceptance
- [ ] A2.1 `POST /api/extract` for sample (a) returns a contract-shaped response with a danger alert and BP flagged if below 0.85.
- [ ] A2.2 `pytest` passes; response shapes validated against pydantic models that mirror the contract.
- [ ] A2.3 No network access.
