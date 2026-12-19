# FIX_RECOMMENDATIONS (prioritized, generalizable, no fixture-specific patches)

Score effects are **estimates**. A-numbers refer to [CLAUDE_AUDIT_REPORT.md](CLAUDE_AUDIT_REPORT.md), and failing cases to [CLAUDE_TEST_REPORT.md](CLAUDE_TEST_REPORT.md). Never hard-code known cases: every item below changes a general mechanism.

## 1 · Invalid-response prevention
1. **Degraded path instead of 502/422 (A1).** On a plan parse error, a `prove()` failure or a budget overflow, retry once with the existing `direct` prompt and validate it. If that also fails, return a schema-valid `insufficient_info` that cites the best policy record. Never let an internal failure reach the client as non-200 when a valid answer is possible. *Each avoided invalid response: 0 → about 20–60 pts.*
2. **Best-effort five-record truncation (A1).** When the minimal proof exceeds 5 IDs, return the decision with policy + decisive sources truncated to 5, instead of `422 No complete proof within five records`.
3. **Guard against output truncation.** Check `finishReason` and the length of the plan. On `MAX_TOKENS`, take the fallback above (or re-ask with a compact plan) instead of `JSON.parse` throwing.

## 2 · Decision correctness
4. **Move boolean structure into code (A2; fixes claude-003, likely -004/-024).** Let the schema express `{all:[…]}` / `{any:[…]}` trees over atoms. Evaluate them with the existing Kleene max/min, and do minimal-proof search over the tree (or a deterministic CNF conversion). Ask the model to attach the verbatim condition text per node, so a check can flag "and/both/as well as" phrases mapped to `any`.
5. **Outcome-based conflict handling (A4).** Decide conflicts on the *test outcome*, not on raw values. Same-side conflicts resolve to ±1. Only outcome-splitting equal-authority conflicts produce `insufficient_info`. Port `audit_repro.mjs` F1/F1b as regression tests.
6. **Exception atoms with explicit applicability.** Represent "general rule unless exception" as `any:[general, all:[exceptionApplies, relaxedTest]]`. With item 4 this is native. Require evidence that the exception applies, because an unproven exception keeps the general rule in force.

## 3 · Evidence correctness and minimality
7. **Provenance verification (A3; fixes claude-024-type errors).** Keep an observation only if its cited source text contains the numeric value (existing `contains()` helper), or, for 0/1 categorical values, a model-supplied `quote` that is a verified substring of that source. Validate `rank` against cues: correction wording for rank 3, official wording for rank 2. Unverifiable observations become *missing*, never a pass.
8. **Split bundled sources (A5; fixes claude-002).** For a multi-source observation, also offer each source that independently verifies the value as a singleton alternative. `prune()` then keeps the shortest proof.
9. **Post-hoc removal test.** After choosing `options[0]`, re-run `prove()` with each cited ID removed from the plan's sources. If the decision and proof survive, drop that ID. This is cheap (≤ 5 re-evaluations) and makes minimality verifiable.

## 4 · Generalization
10. **Identity by ID (A7).** Accept parentheticals between the name and the verb in `markNames`. Extract roll or registration numbers from the question, and mark records that name the student with a different ID as `[different student]`.
11. **Field-agnostic authority logic (R1).** Replace the hard-coded field regex list with the atom's own `field` string, plus synonyms supplied by the model, so the "unchanged" and supersession rules apply to any field.
12. **Time-aware deadlines (R2).** Allow `YYYYMMDDhhmm` targets when the policy or record states a time.

## 5 · Deployment reliability
13. **Timeout and retry budget (A6).** Use one Gemini attempt with about 35–40 s inside `maxDuration: 55`, or a first attempt of 25 s or more. Retry only on network or 5xx errors. In the live run, 7/30 requests (23 %) showed the 10 s-abort-plus-retry latency signature.
14. **Plan tracing for diagnosis.** Behind a server-side flag, log the (redacted) Gemini plan and the `prove()` state per clause for non-100 test cases. Claude-004's root cause could not be confirmed from outside because the plan is not observable.
15. **Global rate protection (R3).** The per-instance `active >= 12` guard does not protect a shared quota. Prefer a provider-level limit or a shared token bucket.

## 6 · Runtime token efficiency
16. Send only `{n, text}` to the model (drop the unused `id`; positions map back to IDs in code). That saves about 60–120 input tokens per request.
17. Keep `thinkingLevel: 'minimal'`, but if item 4 is adopted, measure whether a small thinking budget improves nested-logic accuracy enough to justify the cost. Measure; don't assume.

## Suggested regression additions (for Ratan to port)
- claude-002, -003, -004 and -024 (live failures).
- Offline `prove()` tests F1, F1b, F2, F3, F4a/b, F5a/b from `audit_repro.mjs`. These are deterministic and need no Gemini quota.
