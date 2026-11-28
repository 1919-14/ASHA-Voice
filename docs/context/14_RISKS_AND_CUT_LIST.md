# 14. Risks and cut list

## 1. Risks and mitigations
| Risk | Impact | Mitigation |
|---|---|---|
| Chrome speech output differs from expectations (Devanagari, digits, no alternatives) | Extraction misses | Normaliser handles all forms; capture real transcripts early (human); fixtures |
| Speech API unavailable (Firefox/Safari, no mic on judge machine) | Judges cannot speak | Sample buttons and typed input always work; the video proves the voice flow |
| Docker start fails on a clean machine | Disqualification risk | `clean_start_test.sh` from a fresh clone; second person test; committed lockfiles |
| App needs keys or network at startup | Disqualification risk | Zero-env start test; grep for keys; no LLM on default path |
| Time runs out | Incomplete core | Cut list below; core first; submit Monday afternoon |
| Overstated claims in the deck | Credibility loss | Claims checked against this folder; numbers only from `docs/EVAL_RESULTS.md` |
| Danger rules misleading | Safety concern | Illustrative, unreviewed flag, "consider referral as per protocol" wording |
| Evaluation seen as circular | Credibility | State simulation and worker assumptions; report flag recall, precision and read-back cost, not just silent error rate |
| Hindi number table errors | Wrong extraction | Hindi speaker review; table-driven tests for all 1 to 100 |
| Hosted live link breaks | None (optional) | Never block submission on it |

## 2. Cut list (cut in this order)
1. Server-side ASR profile.
2. Live link.
3. Service worker (keep the IndexedDB queue).
4. Real-audio evaluation set (keep simulated set).
5. Records tab polish.
6. Devanagari coverage beyond digits and common words (keep Roman Hinglish).
**Never cut:** confidence gate, spoken read-back, voice correction with keypad fallback, danger prompt, one-command Docker start, tests, honest README.
