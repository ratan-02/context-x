# CONTEXT-X · Evidence Intelligence Engine

[Public repository](https://github.com/ratan-02/context-x) · [AI usage log](PROMPTS.md) · [Demo packet](public/sample.json)

[Live application](https://context-x-iota.vercel.app) · [POST endpoint](https://context-x-iota.vercel.app/api/context-war)

Production runs [d728f538c0fe1a6b70e4126d9218144b10e01839](https://github.com/ratan-02/context-x/commit/d728f538c0fe1a6b70e4126d9218144b10e01839) (deployed as `dpl_jjsLRxLaAbCvozcmPDAFZmHzNkeH`), adding `singlePolicyAlternatives` to minimize redundant standalone FINAL notices on agreed disqualifiers alongside the handler-entry shared 26-second deadline and `recoverSiblingConflicts`. The subsequent documentation-only commit records the deployment ID and zero-quota verification. Previous deployment ran [66d7c25a6b392be55fd9e7bb1c1ce50f5685f138](https://github.com/ratan-02/context-x/commit/66d7c25a6b392be55fd9e7bb1c1ce50f5685f138) (`dpl_EhbPC4zvjXvDsvdFFitNe8kibLrq`), which scored 6/6 valid, 6/6 decisions, 5/6 exact sets (98.00/100 mean, 0 `429`) on 6 brand-new extreme 30-document live tests. Previous deployment ran [ede13c0ac4ece10b6ad97238e74106b45d05a0e0](https://github.com/ratan-02/context-x/commit/ede13c0ac4ece10b6ad97238e74106b45d05a0e0). Five anonymous live checks (nexa-01, claude-024, unseen-401, unseen-406, unseen-405) returned HTTP 200 with exact decisions and evidence across all three outcomes. These are regression checks. A model-specific limit was observed in production. The frozen testing project is unchanged.

Previous v6 deployment used source commit [9a296c7af0b7d3950ee9a51177794e401baef288](https://github.com/ratan-02/context-x/commit/9a296c7af0b7d3950ee9a51177794e401baef288) (deployed as `dpl_97f2jkQBa9Q5zqPC6uwUASK19LJE`). The subsequent documentation-only commit records the live URL, source hash and external verification results. Anonymous production checks returned HTTP 200 for `/`, `/app.js`, `/style.css` and `/sample.json`, HTTP 404 for `/.env.local` and `/lib/gemini.js`, HTTP 400/405/415 for invalid requests, and HTTP 200 with 100/100 exact answers on the official `nexa-01` demo (`["D1","D3","D5"]`), `claude-002` (`["D2","D3","D7"]`), `claude-003` (`["D1","D7","D16","D17"]`) and `claude-004` (`["D2","D7","D25","D29"]`). Subsequent live checks on `claude-024` and fresh unseen packets hit HTTP 429 (`Gemini rate limit reached. Retry later.`) on the shared Gemini quota.

**Context War** asks which five records, or fewer, prove whether a student qualifies for a placement drive. This app reads the entire fictional packet of 30 records. The interface accepts pasted or uploaded JSON and displays the cited originals beside the decision.

## Run locally

Use Node.js 24 and npm. Run `npm ci`, copy `.env.example` to `.env.local`, and enter a fresh Gemini key privately as `GEMINI_API_KEY`. Keep the file out of source control and cloud sync. Optional `GEMINI_MODEL` overrides the tested default `gemini-3.1-flash-lite` with a compatible model. Start `npm run dev` and open http://127.0.0.1:3000. Load sample and choose Analyse case.

Deploy from the repository root on Vercel with Node 24, static output `public`, and the API function in `api/`. Set the key as a Sensitive production environment variable before deployment. No client-side key, database, telemetry SDK or stored case history. Use fictional inputs only. Questions and records are sent to Google for inference.

## HTTP contract

POST `/api/context-war` with Content-Type application/json.

```json
{
  "case_id": "nexa-01",
  "question": "Does Asha qualify for Nexa?",
  "documents": [
    {"id":"D1","text":"Nexa final policy requires CGPA >= 7.0 and zero active backlogs."},
    {"id":"D2","text":"Draft policy requires CGPA >= 7.5."},
    {"id":"D3","text":"Asha has CGPA 7.2."},
    {"id":"D5","text":"Asha has zero active backlogs."}
  ]
}
```

```sh
curl -sS http://127.0.0.1:3000/api/context-war -H "Content-Type: application/json" --data-binary @public/sample.json
```

HTTP 200 returns exactly

```json
{"decision":"eligible","evidence":["D1","D3","D5"]}
```

Decisions are `eligible`, `ineligible`, or `insufficient_info`. Evidence contains 1–5 distinct supplied IDs. Order has no scoring significance.

- Case ID is a nonblank string up to 128 characters or safe integer. Aliases are caseId and id. Question (alias query) is a nonblank string up to 1,500 characters.
- Documents (records or docs) is an array of 1–60 objects. Each has a unique nonblank string id (doc_id, document_id, docId) up to 128 characters and nonblank text (content, body) up to 5,000. Include source authority and scope in the text. Extra metadata is ignored.
- HTTP errors carry an error message. 400 malformed packet, 405 wrong method, 413 over 96,000 bytes, 415 wrong media type, 422 no representable proof or search budget exceeded, 429 busy or quota exhausted, 5xx configuration, provider or timeout failure. No fallback verdict. The challenge specifies no valid response for a proof requiring six distinct records.

## Reasoning and evidence

1. The server validates the packet, excludes the case ID from inference and masks longer-name collisions and same-name different-roll collisions in `lib/identity.js` (keeping original records intact for citations). It sends one structured Gemini request (`{n, text}` only in hybrid mode) with trusted system instructions separate from the untrusted question and records. Position references are mapped back to original IDs.
2. Gemini selects applicable final policies, resolves scoped supersession and extracts mandatory clauses (`clauses[]`, AND across clauses) containing nested boolean expression trees (`all` / `any` / `atom` up to depth 3 inside each clause) with source-linked observations and verbatim `quote` snippets. An exemption or alternative path is represented directly in the tree without LLM-side CNF flattening.
3. Deterministic provenance checks in `lib/authority.js` verify `quote` overlap, reject unofficial/rumor/chat/blog/self-guess sources and unpublished/under-review numeric claims, validate numeric values (including word numbers, `YYYYMMDD`/`YYYYMMDDHHMM` dates and duration unit conversions), split independently verified multi-source observations so duplicate proofs can be minimized, downgrade unverified `rank: 3` claims lacking correction cues, prevent general policy records from citing themselves as student facts, equalize same-office rank 1 and 2 claims, and enforce field-agnostic `"unchanged"` and explicit supersession rules.
4. `lib/proof.js` binds strict vs inclusive date/time operators, checks categorical predicates, retains equal-authority disagreements at the highest rank (`state = 0`), and evaluates nested `all`/`any`/`atom` trees using three-valued Kleene logic (`1`, `-1`, `0`) with inclusion-minimal proof set pruning (`<= 5` records, deterministic positional tie-breaking).
5. The validator checks shape, decision and IDs. `maxOutputTokens` is `8192`. Gemini has a 20-second initial deadline and at most one 25-second retry for timeout, network or 5xx errors; if a non-empty `hybrid` response fails JSON parsing or `prove()` with 502, it falls back once to `direct` mode and validates `valid()`. For a structured model-specific 429 on the default Gemini 3.1 Flash-Lite, the server can use Gemini 3.5 Flash-Lite once within the same two-call budget. Warm instances observe provider cooldowns. Shared or unclassified limits and exhausted backup capacity return 429 with Retry-After. The server never fabricates a verdict on quota failure or an unrepresentable proof (422). The API caps concurrent analyses per warm instance at 12.

## Live stress tests

Run `node tests/live.js challenge repeat`, `node tests/live.js blind repeat` and `node tests/live.js reserve repeat` from the project root. These call the production endpoint with fictional data and consume Gemini quota. Each fixture has 30 shuffled records and preassigned acceptable evidence sets. Results include HTTP status and end-to-end latency. Failed calls count as zero. See [packets](tests/challenge.js) and [measured results](results).

V4 introduced a name disambiguation pass for longer names in common English record formats. It works on a copy, retaining the original records for citations. The verifier checks explicit numeric supersession, unchanged fields, competing final thresholds, and standalone policy amendments against the extracted source texts. These checks depend on correct field extraction. They do not cover every possible phrasing or student alias.

V5 also asks for explicit negative evidence for each alternative. The 12 original difficult cases and 10 blind cases became regression tests once used to improve the engine. Five reserve packets were kept separate until V5.

The final validator also checks student corrections accidentally classified as policies, explicit calendar cutoffs and equal authority from the same office. The first attempts used three successive builds. The final run repeats known packets, so its score is a regression result. These are synthetic tests using the competition formula.

| Production run | Packets | Decisions | Exact sets | Mean score | Invalid | Mean ms |
|---|---:|---:|---:|---:|---:|---:|
| [challenge v3](results/live-challenge-v3.json) | 12 | 6 | 1 | 57.52 | 1 | 2896 |
| [challenge v4](results/live-challenge-v4.json) | 12 | 11 | 11 | 91.67 | 1 | 3183 |
| [challenge v5](results/live-challenge-v5.json) | 12 | 12 | 12 | 100.00 | 0 | 2374 |
| [challenge final](results/live-challenge-final.json) | 12 | 12 | 12 | 100.00 | 0 | 2001 |
| [blind v4](results/live-blind-v4.json) | 10 | 10 | 9 | 99.14 | 0 | 1704 |
| [blind v5](results/live-blind-v5.json) | 10 | 10 | 9 | 97.00 | 0 | 1513 |
| [blind final](results/live-blind-final.json) | 10 | 10 | 10 | 100.00 | 0 | 2094 |
| [reserve v5](results/live-reserve-v5.json) | 5 | 5 | 4 | 97.60 | 0 | 1759 |
| [reserve final](results/live-reserve-final.json) | 5 | 5 | 5 | 100.00 | 0 | 2039 |
| First attempts across successive builds | 27 | 21 | 14 | 80.36 | 1 | 2244 |
| Final deployment regression | 27 | 27 | 27 | 100.00 | 0 | 2043 |

## Original evaluation and offline tests

```sh
npm test
python -B tests/test_external.py
node tests/audit.js
npm run evaluate -- dev direct gemini-3.1-flash-lite
npm run evaluate -- dev hybrid gemini-3.1-flash-lite
npm run evaluate -- holdout hybrid gemini-3.1-flash-lite
npm run evaluate -- fresh hybrid gemini-3.1-flash-lite
npm run evaluate -- unseen hybrid gemini-3.1-flash-lite
```

69 offline Node tests and 4 Python evaluator tests pass. The audit needs Git and .env.local. Live runs consume quota and write per-case measurements in [results](results). Each original evaluation (`dev`, `holdout`, `fresh`) has eight cases; [unseen](tests/unseen.js) adds 16 difficult 30-record packets designed to test nested logic, compound exceptions, same-name different-roll collisions, time-aware cutoffs, unpublished numeric fields, duration conversions and competing policies. Earlier prompts are recorded in PROMPTS.md.

| Run | Mean /100 | Correct | Evidence /60 | Exact sets | Invalid | Mean ms | Mean tokens |
|---|---:|---:|---:|---:|---:|---:|---:|
| Direct 3.1 dev |87.25|7/8|52.25|5/8|0|1497|903|
| Hybrid v1 3.1 dev |77.25|6/8|47.25|5/8|1|981|—|
| Hybrid v2 3.5 dev |87.5|7/8|52.5|7/8|1|1289|—|
| Hybrid v2 3.1 dev |100|8/8|60|8/8|0|1218|1268|
| Hybrid v2 3.1 initial holdout |92.5|7/8|57.5|7/8|0|1261|1316|
| Hybrid v3 3.1 dev |100|8/8|60|8/8|0|1503|1330|
| Hybrid v3 3.1 fresh holdout |100|8/8|60|8/8|0|1049|1370|
| Claude 30-case audit (v5 baseline, live) |94.48|27/30|58.48|26/30|0|3856|—|
| **Claude 30-case audit (v6, local)** |**100.00**|**30/30**|**60.00**|**30/30**|**0**|**1230.6**|**2780**|
| Unseen 16-case suite (v5 baseline, local) |65.80|8/16|45.80|5/16|0|1361.8|1981|
| **Unseen 16-case suite (v6, local)** |**99.25**|**16/16**|**59.25**|**15/16**|**0**|**1845.1**|**2363**|
| **Hybrid v6 3.1 dev** |**100.00**|**8/8**|**60.00**|**8/8**|**0**|**1407.6**|**2050**|
| **Hybrid v6 3.1 holdout** |**100.00**|**8/8**|**60.00**|**8/8**|**0**|**1047.4**|**2051**|
| **Hybrid v6 3.1 fresh** |**100.00**|**8/8**|**60.00**|**8/8**|**0**|**1155.0**|**2059**|

Scoring uses 40 for the right decision plus the maximum of 120 × matching IDs / (returned count + reference count) across accepted sets. Invalid responses including service failures get zero. Latency covers the local engine and Gemini request, excluding pacing. No official qualifying or hidden scores are available. The fresh run averaged 1,187 input tokens and 183.125 remaining tokens. At [Google standard text rates](https://ai.google.dev/gemini-api/docs/pricing#gemini-3.1-flash-lite) of $0.25 and $1.50 per million, that is about $0.00057 per case before free allowances. Actual billing and account quota ceilings were unavailable. A 429 and a 503 occurred in development.

## Limits and disclosure

Synthetic samples are small. Model outputs and service availability vary. Extraction can miss relevant records, misread corrections or follow misleading text. The verifier establishes minimality relative to extracted candidates. Categories reduced to matching/nonmatching may mask distinctions. Equivalent policies, ambiguous scope, missing-policy packets and novel exception structures remain difficult. Search stops over 3,000 candidate sets per pruning step. Abuse controls are per instance, without a global budget. Use for the fictional competition only.

Built originally with Codex following ChatGPT planning, and extended with Antigravity following independent teammate testing and code auditing (`testing/claude`). Pre-existing components are Google's hosted Gemini Flash-Lite models, Node.js standard APIs, Vercel hosting/CLI and Git tooling. Prettier was used for formatting. Vanilla HTML, CSS and JavaScript, no runtime npm dependencies, pretrained local models or starter templates. The demo and scoring rules come from [Klymb Context War](https://www.klymb.ai/learn/hackathon).

## Independent team testing

See [TESTING_GUIDE.md](TESTING_GUIDE.md) for the isolated Vercel deployment, fork workflow and evaluator. Use the testing branches for black-box work. The testing-v1 tag and testing deployment must remain fixed while main evolves. Run `python -B tests/test_external.py` to check the external evaluator locally.
