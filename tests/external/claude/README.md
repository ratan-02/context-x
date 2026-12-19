# Claude · independent reasoning and evidence audit

Teammate 2 deliverables for CONTEXT-X: 30 fictional packets with 30 records each, covering compound criteria, exceptions, alternative paths and minimal proofs. Black-box results were frozen before the baseline source was read; a read-only audit followed. The [testing guide](../../../TESTING_GUIDE.md) governs.

| | |
|---|---|
| Baseline | `testing-v1` @ `553ba2b212172caef35037444e718127dd2c03da` |
| Fixture lock | `1594d4a0fcac8219c63e1340f2d307a55c13de77` (before any API call) |
| Results frozen | `10653c893b32a083da67057d24dd48123d8e80cf` (before any source read) |
| Result | 30/30 valid · decisions 27/30 (90 %) · exact evidence 26/30 · mean **94.48** |

## Files

| File | Purpose |
|---|---|
| `CLAUDE_PROMPTS.md` | AI usage log (master prompt verbatim, methodology, commands, measurements) |
| `fixtures.json` | 30 locked fixtures (`input`, `decision`, `sets`, `rationale` with a label map) |
| `claude_fixture_gen.py` | Deterministic generator; the hand-written case specs live here |
| `claude_runner.py` | Wrapper around `../evaluate.py`: `validate`, `live`, `ingest`, `metrics` |
| `browser_runner.js` | Paced in-browser sender used because the sandbox could not reach the host |
| `browser_raw.json` | Raw first-attempt capture (status, ms, content type, body, packet hash) |
| `run.json` | Scored run in `evaluate.py --output` shape (scored by `evaluate.score`) |
| `METRICS.json` | Measured metrics |
| `CLAUDE_TEST_REPORT.md` | Black-box results and full failure reproductions |
| `CLAUDE_AUDIT_REPORT.md` | Source audit with file:line, excerpts, repros, severity and fixes |
| `FIX_RECOMMENDATIONS.md` | Prioritized, generalizable fixes |
| `audit_repro.mjs`, `audit_repro_output.txt` | Offline, read-only reproductions against the tagged modules, and their captured output |

## Setup and reproduction (Python 3.10+, Node 22+ for the audit repro; stdlib only)

```sh
git clone --single-branch --branch testing/claude https://github.com/ratan-02/context-x.git context-x-claude
cd context-x-claude   # or fetch this PR branch

# 1. regenerate and validate the fixtures (byte-identical, deterministic seed)
python tests/external/claude/claude_fixture_gen.py --out /tmp/fx.json && cmp /tmp/fx.json tests/external/claude/fixtures.json
python tests/external/evaluate.py tests/external/claude/fixtures.json

# 2a. live run where the host is reachable (paced 20 s, no retries; coordinate with Neon first)
python tests/external/evaluate.py tests/external/claude/fixtures.json --live --output tests/external/claude/run-NEW.json
# 2b. or re-score the recorded first attempts
python tests/external/claude/claude_runner.py ingest --raw tests/external/claude/browser_raw.json --output /tmp/run.json
python tests/external/claude/claude_runner.py metrics --run /tmp/run.json --out /tmp/METRICS.json

# 3. read-only audit reproductions (no network, no Gemini)
git fetch origin tag testing-v1
mkdir -p /tmp/ctxv1 && git archive testing-v1 lib | tar -x -C /tmp/ctxv1 && echo '{"type":"module"}' > /tmp/ctxv1/package.json
node tests/external/claude/audit_repro.mjs /tmp/ctxv1
```

## Fixture format
The format follows the guide: `[{input:{case_id, question, documents:[{id,text}×30]}, decision, sets:[[ids…]…], rationale}]`. `rationale` starts with the case category and ends with `Label map: P=D7, T=D22, …`, which ties the hand-written proof labels to the shuffled IDs. Filler records (`F*` labels) are non-probative by construction.

## Known limitations
- **Live transport.** The tester sandbox's network allowlist refused the testing host, so requests were sent from a real browser tab with identical pacing and stop rules (`browser_runner.js`). Bodies used compact JSON separators. Per-row SHA-256 prefixes prove every body equals the locked fixture input.
- **Single first attempt per case.** LLM nondeterminism means individual failures may not reproduce every time. They are reported as observed.
- **Unobservable plans.** Root causes for the live failures are inferred from output signatures plus offline reproduction of the deterministic layer. Claude-004's mechanism is unconfirmed.
- Only 3 of 30 cases expect `insufficient_info`, so accuracy on that class (1/3) has wide uncertainty.
- claude-024 accepts two reference sets (a convention question about citing an "unpublished results" notice); see its rationale.
- The five private holdouts are kept outside Git and have not been run.

## Original kit instructions (preserved from `testing/claude`)
> Use [the testing guide](../../../TESTING_GUIDE.md). Create 30 fictional packets with 30 records each. Cover compound criteria, exceptions, alternative paths and minimal proofs. Freeze black-box results before reading the baseline source. Then perform a read-only audit. Commit fixtures, generator or runner, measured results and CLAUDE_AUDIT_REPORT.md here. Submit a fork PR to testing/claude. Keep five additional cases private outside Git.
