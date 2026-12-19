# CLAUDE_AUDIT_REPORT: read-only source audit of `testing-v1`

- **Baseline:** tag `testing-v1` → `553ba2b212172caef35037444e718127dd2c03da` (verified with `git rev-parse testing-v1^{commit}`).
- **Timing:** the audit started only after black-box results were frozen at `10653c8` (2026-12-19T10:20:29Z).
- **Files read:** `api/context-war.js`, `lib/proof.js`, `lib/authority.js`, `lib/identity.js`, `lib/gemini.js`, `package.json`, `vercel.json`, `.env.example`, `server.js`. Paths matched the guide.
- **Files not read:** `tests/*.js`, `results/*` and `PROMPTS.md`, which may contain answer keys or prior results.
- **Reproduction:** [`audit_repro.mjs`](audit_repro.mjs) imports the tagged modules from a `git archive` copy. It feeds synthetic LLM plans to the deterministic layers with no network calls and no source changes. Its captured output is in [`audit_repro_output.txt`](audit_repro_output.txt). Commands are in README.md.

## Architecture (as implemented)

1. `api/context-war.js` validates and normalizes the packet, then calls `analyse()`.
2. `lib/gemini.js` (hybrid mode) asks Gemini `gemini-3.1-flash-lite` (temperature 0, minimal thinking, JSON schema) for a **CNF plan**: `clauses[]` (AND), each `{policy:[positions], any:[atoms]}` (OR). An atom is `{field, op, target, observations:[{value, rank 1–3, sources}]}`.
3. `lib/authority.js` filters observations (rank promotion, "unchanged" mentions, explicit supersession), binds date operators to policy wording, and reconciles duplicate final policies.
4. `lib/proof.js` `prove()` evaluates the plan with Kleene logic (OR = max, AND = min over {-1, 0, 1}). It combines inclusion-minimal source sets (`join`/`prune`) and returns the shortest set with deterministic lexicographic tie-breaking (`compare`, `options[0]`).

The split between an LLM extractor and a deterministic prover is sound. It explains the clean results on every correction, threshold, date, scope and ineligible case. The defects below concentrate where the LLM output is trusted without verification, and where the prover fails closed into an invalid HTTP response.

---

## Confirmed defects

Severity reflects scoring impact. All score impacts are **estimates**.

### A1 · No fallback: any extraction or proof failure becomes a non-200 response (zero score) · **High**
`lib/gemini.js:113-124`
```js
113	      const plan = JSON.parse(part?.text)
114	      const out = direct ? plan : prove(plan, documents)
115	      if (!valid(out, documents)) throw new Failure(502, 'Invalid evidence.')
...
117	    } catch (err) {
118	      if (err instanceof Failure) throw err
...
124	      throw new Failure(502, 'Invalid or unavailable Gemini response.')
```
`lib/proof.js:50-51, 73-74, 150-151`
```js
51	  if (!ok) throw new Failure(502, 'Unusable reasoning response.')
74	      throw new Failure(422, 'Proof search budget exceeded.')
151	    throw new Failure(422, 'No complete proof within five records.')
```
- **Reproduced:** `audit_repro.mjs` F7 shows that truncated JSON gives 502 after 1 Gemini call (no retry), and an out-of-range position gives 502. F2 shows that a plan whose proof needs 6 records (e.g. the policy split across two records plus four facts) gives **422**.
- **Consequence:** under official scoring an invalid response scores 0. A best-effort valid answer would score at least the evidence overlap, and the decision is often still recoverable. `maxOutputTokens: 4096` (`gemini.js:62`) makes truncation plausible on long packets.
- **Associated test:** no live occurrence in my 30 cases (0 invalid). The offline repros F2 and F7 are the regression tests.
- **Root cause:** the pipeline fails closed at every layer, with no degraded path.
- **Fix (general):**
  - (1) On parse or proof failure, retry once with the `direct` prompt that already exists (`prompts.direct`). Validate it with `valid()`.
  - (2) If that also fails, return a schema-valid conservative answer: `insufficient_info` citing the highest-scoring policy record(s).
  - (3) In `prove()`, when no proof fits in five records, return the decision with the best five-record truncation (policy first, then the sources of the decisive atoms) instead of throwing.
- **Estimated impact:** every occurrence moves from 0 to roughly 20–60 points.

### A2 · The LLM performs CNF distribution; mis-distributed nested logic is accepted unchecked · **High**
`lib/gemini.js:35-36` (prompt) together with `lib/proof.js:136-145`
```text
35	For X unless BOTH Y and Z, emit TWO clauses [X,Y] and [X,Z], never [X,Y,Z]. ...
36	Extract mandatory clauses (AND). Within each clause any is OR of atomic tests ... Distribute alternatives: (A AND B) OR C becomes (A OR C) AND (B OR C).
```
- **Reproduced:** F5a shows that the flattened plan `any:[cgpa≥8.5, cgpa≥7.0, paper]` yields **eligible `["D1","D2"]`**, while the correctly distributed CNF (F5b) yields insufficient_info with all four records.
- **Associated failing tests:** **claude-003**. The live answer `eligible ["D1","D7"]` (policy + transcript, no paper record) is exactly the F5a signature. Also, probably, **claude-004** (exception = "75 % unless (Dean leave AND ≥ 60 %)", the same OR-of-AND shape) and **claude-024**.
- **Root cause:** a small "flash-lite" model at minimal thinking is asked to convert natural-language nested logic into CNF in one pass. Nothing deterministic verifies the structure.
- **Fix (general):**
  - Let the schema express a boolean tree (`{all:[...]}` / `{any:[...]}` nodes over atoms, depth ≤ 3). Evaluate it with the same Kleene max/min in code, and compute minimal proofs over the tree (or convert to CNF in code).
  - Ask the model to quote each policy's condition text per node, so a validator can check that every conjunction word ("and", "both", "as well as") in the quote maps to an `all` node.
- **Estimated impact:** +40 to +60 per affected case. Nested/exception cases were 3 of my 4 failures.

### A3 · Observation values are never verified against their cited source text (provenance) · **High**
`lib/proof.js:130-133`
```js
130	      for (const o of test.observations) {
131	        check(o && Number.isFinite(o.value) && [1, 2, 3].includes(o.rank))
132	        refs(o.sources)
133	      }
```
- **What the check covers:** only the type and range of `value` and `sources`. A helper that would allow verification already exists (`authority.js:3-5` `contains(text, value)`), but it is only used for supersession (`authority.js:68`) and policy corrections (`:156`).
- **Reproduced:** F3. Record D2 says "final ranks have not been published", yet an observation `{value: 300, sources:[2]}` makes the case **eligible `["D1","D2"]`**.
- **Associated failing test:** **claude-024**. The live answer cites D13 (ranks unpublished) inside an eligible proof. A satisfied atom can only cite D13 if the plan assigned D13 a satisfying value.
- **Root cause:** the LLM output is trusted as ground truth for values, ranks and source attribution.
- **Fix (general):**
  - For numeric observations, require `contains(text(source), value)` for at least one cited source. Dates count after YYYYMMDD normalization.
  - For categorical (0/1) observations, add a required short `quote` field and verify it is a case-insensitive substring of the cited record. Drop observations that fail. A dropped observation becomes "missing", which yields insufficient_info, not a fabricated pass.
  - Apply the same idea to `rank`: rank 3 must come from a record containing "correction" (or similar), and rank 2 from a record marked official.
- **Estimated impact:** +48.6 on claude-024-like cases. It also hardens the system against hallucinated IDs or facts in hidden tests.

### A4 · Conflict detection ignores whether the conflict matters (same-side conflicts become insufficient_info) · **Medium**
`lib/proof.js:101-110`
```js
101	    const live = facts.filter((f) => f.rank === best)
102	    if (new Set(live.map((f) => f.value)).size > 1) {
...
109	      return { state: 0, sets: prune(pairs) }
```
- **Reproduced:** F1. Official CGPA values 7.8 and 8.1 against "≥ 7.0" (both pass) return **insufficient_info**. F1b: 6.1 and 6.4 against "≥ 7.0" (both fail) also return insufficient_info instead of ineligible.
- **Consequence:** wrong decisions on "conflict irrelevant to the decision". The task rules ("equally authoritative conflicts imply insufficient_info" *only when* they leave the condition unresolved) say these should be eligible and ineligible respectively.
- **Associated test:** not covered by my 30 live fixtures. My irrelevant-conflict cases (009, 023) put the conflict on a different field or behind another disqualifier, and both passed. F1/F1b are the regression tests. I recommend porting them to the live suite.
- **Root cause:** the code compares raw values rather than test outcomes.
- **Fix:** compute `outcomes = new Set(live.map(f => ops[op](f.value, target)))`. If there is a single outcome, the state is ±1. Cite the smallest set (any one live source is a complete proof of that outcome, or cite every live source if a conservative convention is preferred). Only when outcomes differ, return state 0 with the cross pairs.
- **Estimated impact:** +40 to +60 per affected case.

### A5 · A bundled multi-source observation cannot be minimized (redundant citations) · **Low–Medium**
`lib/proof.js:111-114` and `lib/authority.js:44-45`
```js
113	      sets: prune(live.map((f) => f.sources)),
 45	    if (f.sources.length !== 1) return true
```
- **Reproduced:** F4a. One observation `{sources:[2,3]}` yields evidence `["D1","D2","D3"]`. F4b: the same facts as two observations yield `["D1","D2"]`.
- **Associated failing test:** **claude-002** (cited both equivalent paper records: 91.43 instead of 100). The prompt already says "Separate duplicate proofs as separate observations" (`gemini.js:37`), but the model did not comply. Multi-source observations also bypass all authority filters (`authority.js:45`).
- **Fix:** when an observation has more than one source, add singleton alternatives for each source whose text independently `contains` the value (numeric) or the verified quote (categorical, see A3). `prune` then keeps the shortest.
- **Estimated impact:** about +8.6 per affected case.

### A6 · The 10 s first-attempt timeout causes duplicate Gemini calls on slow responses · **Medium (quota/latency)**
`lib/gemini.js:93-95, 119-120`
```js
 93	          signal: AbortSignal.timeout(
 94	            attempt ? timeout : Math.min(timeout, 10000),
...
119	      if (['AbortError', 'TimeoutError'].includes(err.name)) {
120	        if (!attempt) continue
```
- **Reproduced:** F8. A first call that hangs is aborted at exactly 10 000 ms, and a second call is made (`gemini_calls: 2`).
- **Observed in the live run:** 7 of 30 requests (23 %) took 11.3–12.4 s against a 1.0–2.2 s baseline. This matches a 10 s abort plus a fast retry. The abandoned first generation is still likely billed against the shared quota.
- **Fix:** use a single attempt with a budget close to the platform limit (e.g. 35–40 s within `maxDuration: 55`). Alternatively, raise the first-attempt cap to about 25 s and retry only on network errors or 5xx. Log `stats.calls` per request to confirm.
- **Estimated impact:** no direct score change; roughly 20 % fewer Gemini calls and lower tail latency on this workload.

### A7 · Identity disambiguation silently disabled when the question contains a roll number · **Low**
`lib/identity.js:4-7`
```js
4	  const name = question.match(
5	    /^\s*(?:does|can|is|would|will)\s+([\p{L}'’-]+(?:\s+[\p{L}'’-]+){0,4}?)\s+(?:qualify|join|apply|meet|eligible|be eligible|satisfy)\b/iu,
6	  )?.[1]
7	  if (!name) return documents
```
- **Reproduced:** F6a. For "Does Meera Iyer (roll 21CS044) qualify…" the record "Meera Iyer Sharma has…" is **not** marked. F6b: without the roll number it is marked `[different student: Sharma]`.
- **Consequence:** the deterministic namesake guard never runs for questions that carry an ID. Roll numbers, the strongest identity key, are never used. The live identity cases (001, 025) still passed because the LLM handled them.
- **Fix:** allow an optional parenthetical or ID between the name and the verb. Extract roll or registration IDs from the question, and mark records that name the student with a *different* ID.
- **Estimated impact:** low on my suite; it is a risk on hidden namesake cases.

---

## Potential risks (not confirmed as defects)

| # | Location | Risk |
|---|---|---|
| R1 | `authority.js:6-16` | Hard-coded field vocabulary (backlog, CGPA, attendance, degree, branch, experience, score, credits, graduation). The "unchanged" filter and the policy-reconciliation logic only work for these words. Fields like "internship weeks" or "contest rank" silently skip that logic. This is generalization risk, not hidden-test overfitting, since no case-specific constants were found. |
| R2 | `authority.js:76-109`, `proof.js:112` | Dates are compared at day granularity (YYYYMMDD). Same-day deadlines with times ("before 18:00 on 15 Nov") cannot be decided correctly. |
| R3 | `api/context-war.js:4,38` | The `active >= 12` concurrency guard is per serverless instance and returns 429 to the client. It gives no global protection for the shared Gemini quota. |
| R4 | `proof.js:100-101` | Rank strictly dominates (an official correction beats official records regardless of date), so correctness depends entirely on the LLM scoping a correction to the right student and field. The live identity cases passed. |
| R5 | `gemini.js:56-58` | Each document is sent as `{n, id, text}`, but only positions are used downstream. The `id` field is unused input tokens (about 2–4 tokens × 30 records per request). |
| R6 | `proof.js:9` | `validText` uses UTF-16 length, consistent with the evaluator. No issue was observed. |

## Checked and found sound

- **Request validation:** content-type, 96 KB limit, IDs, duplicates and 1–60 records (`api/context-war.js:13-37`, `proof.js:10-37`).
- **Response validation:** output passes `valid()` before return (`proof.js:38-49`, `gemini.js:115`), so hallucinated or out-of-range IDs cannot reach the client. They become 502 instead (see A1).
- **Secrets:** the key comes from the environment only, is sent in a header, and is never logged. `redirect: 'error'` is set and no key is in the repo (`.env.example` is empty). Untrusted data goes in the user turn as JSON, separate from the system instruction. Injection case 027 passed.
- **Kleene combination and evidence pruning:** inclusion-minimal pruning is correct (`proof.js:66-84`), and tie-breaking is deterministic (`compare`, `options[0]`).
- **Dependencies:** none (`package.json` has no dependencies). The engine pin is Node 24.x; the repro ran on Node 22 without issue.

## Stylistic (no action required)
Dense regex heuristics in `authority.js` would benefit from named constants and unit tests per pattern. The comments state intent well.
