# CONTEXT-X · Evidence Intelligence Engine

[Public repository](https://github.com/ratan-02/context-x) · [AI usage log](PROMPTS.md) · [Demo packet](public/sample.json)

[Live application](https://context-x-iota.vercel.app) · [POST endpoint](https://context-x-iota.vercel.app/api/context-war)

Vercel production runs source commit [f812d0f321b7043e1d8d694b73f7b5ed5f67677f](https://github.com/ratan-02/context-x/commit/f812d0f321b7043e1d8d694b73f7b5ed5f67677f). The subsequent documentation-only commit records the live URL, source hash and verification results. Anonymous production checks returned HTTP 200 for the homepage and all three decision classes. The demo returned eligible with D1, D3 and D5.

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

1. The server validates the packet, excludes the case ID from inference and sends one structured Gemini request with trusted system instructions separate from the untrusted question and records. Position references are mapped back to original IDs.
2. Gemini selects applicable final policies, resolves scoped supersession and extracts mandatory clauses with alternative tests and source-linked observations. An exemption can satisfy a clause. Official corrections outrank official facts, which outrank plain facts. Unchanged fields can still use the original source.
3. JavaScript compares numeric values and encoded dates, checks categorical predicates and retains disagreements at the highest rank. Missing observations stay unknown. OR needs one success or all failures. AND needs all successes or one failure. A proven failure wins over uncertainty elsewhere.
4. Each observation has candidate source sets. Union these for joint requirements, branch for alternatives and discard strict supersets after each union. This retains shared records across requirements and minimizes total citation count. Conflicts include both sources. Missing evidence uses the relevant policy plus any facts needed to rule out alternatives. Sets over five cannot shrink through union and are discarded. The smallest remaining proof wins with deterministic positional tie-breaking.
5. The validator checks shape, decision and IDs. Each inference has a 20-second timeout and at most one transient network or 5xx retry. The API caps concurrent analyses per warm instance at 12.

## Tests and live evaluation

```sh
npm test
node tests/audit.js
npm run evaluate -- dev direct gemini-3.1-flash-lite
npm run evaluate -- dev hybrid gemini-3.1-flash-lite
npm run evaluate -- fresh hybrid gemini-3.1-flash-lite
```

35 offline tests passed. The audit needs Git and .env.local. Live runs consume quota and write per-case measurements in [results](results). Each run has eight cases. Development includes the short official demo. Other cases use synthetic 30-record packets with shuffled positions. The initial holdout became a regression suite after prompt revision. Run `npm run evaluate -- holdout hybrid` for that suite with the current prompt. Earlier prompts are recorded in PROMPTS.md.

| Run | Mean /100 | Correct | Evidence /60 | Exact sets | Invalid | Mean ms | Mean tokens |
|---|---:|---:|---:|---:|---:|---:|---:|
| Direct 3.1 dev |87.25|7/8|52.25|5/8|0|1497|903|
| Hybrid v1 3.1 dev |77.25|6/8|47.25|5/8|1|981|—|
| Hybrid v2 3.5 dev |87.5|7/8|52.5|7/8|1|1289|—|
| Hybrid v2 3.1 dev |100|8/8|60|8/8|0|1218|1268|
| Hybrid v2 3.1 initial holdout |92.5|7/8|57.5|7/8|0|1261|1316|
| Hybrid v3 3.1 dev |100|8/8|60|8/8|0|1503|1330|
| **Hybrid v3 3.1 fresh holdout** |**100**|**8/8**|**60**|**8/8**|**0**|**1049**|**1370**|

Scoring uses 40 for the right decision plus the maximum of 120 × matching IDs / (returned count + reference count) across accepted sets. Invalid responses including service failures get zero. Latency covers the local engine and Gemini request, excluding pacing. No official qualifying or hidden scores are available. The fresh run averaged 1,187 input tokens and 183.125 remaining tokens. At [Google standard text rates](https://ai.google.dev/gemini-api/docs/pricing#gemini-3.1-flash-lite) of $0.25 and $1.50 per million, that is about $0.00057 per case before free allowances. Actual billing and account quota ceilings were unavailable. A 429 and a 503 occurred in development.

## Limits and disclosure

Synthetic samples are small. Model outputs and service availability vary. Extraction can miss relevant records, misread corrections or follow misleading text. The verifier establishes minimality relative to extracted candidates. Categories reduced to matching/nonmatching may mask distinctions. Equivalent policies, ambiguous scope, missing-policy packets and novel exception structures remain difficult. Search stops over 3,000 candidate sets per pruning step. Abuse controls are per instance, without a global budget. Use for the fictional competition only.

Built with Codex following ChatGPT planning. Pre-existing components are Google's hosted Gemini Flash-Lite models, Node.js standard APIs, Vercel hosting/CLI and Git tooling. Prettier was used for formatting. Vanilla HTML, CSS and JavaScript, no runtime npm dependencies, pretrained local models or starter templates. The demo and scoring rules come from [Klymb Context War](https://www.klymb.ai/learn/hackathon).

