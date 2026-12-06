# BENCH-1 benchmark kit

This kit exists so a real ASHA-Voice benchmark can be run without building tooling on
the spot. **No human recordings are in this repository, and no WER claim is made.**
The prompts are synthetic; read them aloud with consent and follow the protocol in
`docs/BENCHMARK_RESULTS.md`.

1. `python tools/benchmark/make_script.py` writes `script.csv`: 100 prompts, six
   seconds each, ten minutes.
2. Open `index.html` in a browser (double-click is fine; it is static and uploads
   nothing). Load `script.csv`, record with the browser's speech recognition, or type
   and paste transcripts. Responses are kept in this browser's local storage.
3. Click **Export recordings CSV**. Optionally paste extracted-field JSON from the app
   into the `pred_json` box per row, or leave it empty.
4. Score offline:

   ```bash
   python tools/benchmark/score.py benchmark-recordings.csv --out results.json
   ```

   WER is always reported. Field accuracy is reported only when `pred_json` is
   present; otherwise the scorer says it was not measured.

## Privacy and consent

Recordings contain patient names and villages. Obtain consent, keep the audio and the
exported CSV off shared machines, and do not commit them. The repository's
`.gitignore` excludes `tools/benchmark/recordings/` and `*.wav` under the kit.

## Limits

Browser speech recognition is not the app's ASR pipeline; it is a convenient capture
path. The static page does not call the backend. For end-to-end field accuracy, run
the app on the same prompts and paste its extracted fields into `pred_json`.
