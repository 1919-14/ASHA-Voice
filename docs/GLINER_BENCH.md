# GLiNER Space benchmark

Measured on the deployed Space, not on a laptop or a Colab VM. Every number below
comes from `scripts/measure_gliner.py` against
`https://vssksn-asha-voice-gliner.hf.space`.

| | |
|---|---|
| Hardware | CPU Basic, 2 vCPU, 16 GB, 50 GB ephemeral disk |
| Model | `fastino/gliner2.5-multi-v1` (287M, mDeBERTa-v3 base, multilingual) |
| Revision | `7b005274e82da37dcf1f5fd9d6a2ef413c6a004c` (pinned with `GLINER_REVISION`) |
| Torch threads | 2 (pinned with `GLINER_THREADS`, so the web server keeps a core) |
| Service | Docker, FastAPI + uvicorn, one worker, port 7860 |

## Method

- **Server time** is measured inside `/extract`: entry and exit timestamps, so it
  excludes the HF proxy, TLS and the network. It is the number to compare against
  the backend's 8s budget.
- **Wall time** is measured by the client and includes the proxy. It is what a
  health worker actually waits for.
- 30 realistic visit sentences: conditions, procedures, medicines, a misspelling,
  Devanagari, and clean negatives.
- Concurrency: 9 requests through a pool of 3, to see what two vCPUs do when a
  second worker submits at the same time.
- Weights were already resident: this is a warm Space, which is what the keepalive
  is for. Cold start is reported separately as load time.

## Results

| Metric | Value |
|---|---|
| Weight load at startup | 16.3 s |
| First request after load (wall) | 451 ms |
| Warm wall p50 / p95 | 438 / 478 ms |
| Warm server p50 / p95 | 166 / 202 ms |
| 3 concurrent, wall p95 | 1,189 ms |
| 3 concurrent, server p50 | 284 ms |
| Peak RSS | 2,889 MB of 16 GB |

## Gate

The gate agreed before deploying was: warm p95 at or under 2.5 s single-user, and
at or under 4 s at 3 concurrent.

- Single-user: 478 ms against 2,500 ms — **pass**.
- 3 concurrent: 1,189 ms against 4,000 ms — **pass**.

Decision: ship the tier always-on, in parallel with the rules, with no
quantization and no smaller model. Nothing needed the fallback path.

## What this replaces

An earlier ~2.5 s figure came from a Colab CPU notebook. It was never a Space
measurement: different host, different container, and no web server competing for
the cores. The real warm number is roughly **five times faster** than that
estimate, which is why the estimate was not used to design the tier.

## Limits

- No accuracy claim. These are timings, not recall or precision; the extraction
  evaluation is `docs/EVAL_HISTORY.md`.
- One Space, one run. Uptime and latency drift are tracked by the keepalive
  monitor, not by repeating this script.
- The Space has 2 vCPU. Four simultaneous callers will queue, by design: the
  backend's timeout is what protects the visit, not this service's throughput.
- Free CPU Basic sleeps after 48 h idle; the keepalive holds it awake.
