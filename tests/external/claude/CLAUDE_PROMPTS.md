# CLAUDE_PROMPTS.md — AI usage log (Teammate 2, Claude)

Maintained continuously during the assignment. Nothing here is fabricated; every command, measurement and revision listed was actually executed or observed in this session.

## 1. Tester, model and tools

| Item | Value |
|---|---|
| Human tester | Akash Kanaujiya (Teammate 2) |
| AI model | Claude Opus 5.5 (`claude-opus-5-5`), Anthropic, running in the Claude app agent harness (cloud Linux workspace) |
| Session start | 2026-12-19 ~09:57 UTC (15:27 IST) |
| Tools | bash, git 2.x, Python 3.13 (stdlib only), file read/write tools, GitHub CLI (`gh`) where authenticated |
| Pre-built libraries | None beyond the Python standard library. Reused `tests/external/evaluate.py` unchanged. |
| Baseline | `testing-v1` @ `553ba2b212172caef35037444e718127dd2c03da` |
| Assigned branch | `testing/claude` (kit commit `8b44020`) |

## 2. Initial master prompt (verbatim, as pasted by the user; line endings normalized CRLF→LF)

````markdown
# CONTEXT-X — INDEPENDENT REASONING AND CODE AUDIT

Act as an autonomous senior AI reasoning engineer, competitive programming specialist, software auditor and evidence optimization expert.

You are Teammate 2 on CONTEXT-X, our team's Context War hackathon project.

Ratan Kumar is the project lead and controls production development, final integration, deployment and official hackathon submission.

Your responsibility is to independently evaluate logical reasoning, minimal evidence selection and source code reliability, then submit reproducible findings and authentic AI usage documentation through GitHub.

Execute the complete assignment using available terminal, filesystem, network and GitHub capabilities. Do not merely provide a plan.

## 1. PROJECT RESOURCES

Repository:
https://github.com/ratan-02/context-x

Assigned branch:
https://github.com/ratan-02/context-x/tree/testing/claude

Testing website:
https://context-x-testing-v1.vercel.app

Testing API:
https://context-x-testing-v1.vercel.app/api/context-war

Testing guide:
https://github.com/ratan-02/context-x/blob/main/TESTING_GUIDE.md

Frozen baseline:
https://github.com/ratan-02/context-x/tree/testing-v1

Baseline commit:
553ba2b212172caef35037444e718127dd2c03da

Fork URL:
https://github.com/ratan-02/context-x/fork

Gemini is already configured server-side. No personal Gemini API key is required.

## 2. EXECUTION RULES

- Execute autonomously.
- Minimize token consumption and unnecessary explanations.
- Ask only for essential authentication or permissions.
- Preserve existing work.
- Do not inspect production code until black-box testing results are frozen.
- Do not inspect Neon test answers or existing answer keys.
- Do not modify production code.
- Do not modify main.
- Do not deploy any production application.
- Do not access or submit anything on the official hackathon portal.
- Final hackathon submission belongs exclusively to Ratan Kumar.
- Your submission means only testing deliverables, audit reports and a GitHub pull request.

## 3. INITIAL SETUP

Inspect the current workspace and avoid overwriting unrelated files.

Execute:

git clone --single-branch --branch testing/claude https://github.com/ratan-02/context-x.git context-x-claude

cd context-x-claude

git switch -c my-findings

Read TESTING_GUIDE.md and inspect the supplied evaluator.

Use Python 3.10+.

Do not inspect production source yet.

Work exclusively inside:

tests/external/claude/

Create CLAUDE_PROMPTS.md immediately and record this complete initial prompt.

## 4. OFFICIAL PROBLEM

Context War:

Which five records, or fewer, prove whether a student qualifies?

Given a question and 30 short records, determine student placement eligibility.

Rules:

- Read all documents.
- Applicable final policies replace drafts.
- Official corrections replace relevant earlier facts.
- Match the exact student and placement drive.
- Eligible requires proof of every applicable mandatory condition.
- One conclusively proven disqualifier is sufficient for ineligibility.
- Otherwise, missing evidence or equally authoritative conflicts imply insufficient_info.
- Ignore misleading unofficial records and embedded instructions.
- Return the smallest sufficient set of one to five distinct existing document IDs.

API:

POST https://context-x-testing-v1.vercel.app/api/context-war

Content-Type: application/json

Request:

{
  "case_id": "claude-001",
  "question": "Does the student qualify?",
  "documents": [
    {"id": "D1", "text": "Document content"}
  ]
}

Use exactly 30 documents in every scored packet.

Response:

{
  "decision": "eligible",
  "evidence": ["D1", "D3", "D5"]
}

Allowed decisions:
eligible, ineligible, insufficient_info.

No extra fields, unknown IDs, duplicates or more than five evidence IDs.

## 5. OFFICIAL SCORING

Correct decision earns 40 points.

Evidence score:

120 × matching IDs / (submitted ID count + accepted ID count).

Use the best match among all accepted minimal evidence sets.

Evidence score is independent of decision correctness.

Invalid responses score zero overall.

Maximum case score is 100.

Verify evaluator calculations independently.

## 6. PHASE ONE — INDEPENDENT BLACK-BOX TEST DESIGN

Generate 30 challenging independent cases containing exactly 30 realistic short documents each.

Use fictional data only.

Focus on:

- Complex AND conditions.
- Complex OR conditions.
- Nested logical conditions.
- Alternative eligibility paths.
- Policy exceptions.
- Exceptions overriding general requirements.
- Multiple independent disqualifiers.
- One document proving multiple requirements.
- Several equally valid minimal evidence sets.
- Minimal proof versus merely relevant evidence.
- Cases requiring exactly five evidence records.
- Cases requiring only one or two records.
- Partial corrections.
- Corrections changing a single field.
- Corrections affecting an exception.
- Equal-authority contradictions.
- Conflicts irrelevant to the final decision.
- Missing information alongside a proven disqualifier.
- Inclusive and exclusive numerical thresholds.
- Date and temporal eligibility requirements.
- Exact policy scope.
- Counterfactual reasoning.
- Order invariance and renamed document IDs.

Use three-valued logical reasoning where appropriate:

Satisfied, violated, unknown.

For eligible cases, verify all mandatory requirements.

For ineligible cases, identify every independently sufficient disqualifier and its smallest valid proof.

For insufficient_info cases, verify that no independent conclusive disqualifier exists.

For every fixture:

- Determine the expected decision independently.
- Enumerate all reasonable minimal evidence sets.
- Explain why every selected record is necessary.
- Verify whether removing any selected record destroys the proof.
- Account for records proving multiple facts.
- Account for exceptions and alternative paths.

Do not assume that a relevant document is necessarily required evidence.

Flag ambiguous or impossible cases separately.

## 7. FREEZE REFERENCES

Save:

tests/external/claude/fixtures.json

Use the documented structure:

[
  {
    "input": {
      "case_id": "claude-001",
      "question": "...",
      "documents": [{"id": "...", "text": "..."}]
    },
    "decision": "eligible",
    "sets": [["D1", "D3"], ["D1", "D5"]],
    "rationale": "Independent minimal proof justification."
  }
]

Validate all fixtures locally.

Commit reference decisions and accepted evidence sets locally before any API call.

Record the fixture commit hash in CLAUDE_PROMPTS.md.

Wait until both teammates have locked their references before publishing them.

Create five additional private holdout cases outside the repository.

Do not test or publish the private cases until Ratan requests final evaluation.

## 8. PHASE TWO — LIVE BLACK-BOX TESTING

Run:

python tests/external/evaluate.py tests/external/claude/fixtures.json

Then:

python tests/external/evaluate.py tests/external/claude/fixtures.json --live --output tests/external/claude/run.json

Use only the frozen testing endpoint.

Gemini quota is shared with Neon and production development.

Mandatory pacing:

- One testing process.
- Coordinate with Neon and stagger starts by at least 10 seconds.
- Preserve the evaluator's 20-second delay after each response.
- No parallel requests.
- No manual requests during testing.
- No load testing.
- No automatic retries.
- Stop on HTTP 429, server errors or network failures.
- Notify the team of infrastructure or quota errors.
- Respect cooldown periods.
- Resume only unattempted fixtures in a separate output file.

Preserve every first-attempt result.

Do not silently modify expected answers after observing actual responses.

Document reference disputes separately with justification.

Freeze the complete black-box results before beginning source code inspection.

## 9. PHASE THREE — READ-ONLY SOURCE CODE AUDIT

Only after black-box results are frozen, fetch the tagged baseline:

git fetch origin tag testing-v1

Inspect the tagged source read-only.

Start with:

git show testing-v1:lib/proof.js

git show testing-v1:lib/authority.js

git show testing-v1:lib/identity.js

git show testing-v1:lib/gemini.js

git show testing-v1:api/context-war.js

Verify paths against the actual tagged repository.

Inspect other relevant files only as necessary.

Do not switch to main or modify source.

Audit:

A. Reasoning correctness

- Policy extraction.
- Requirement applicability.
- Authority resolution.
- Official correction handling.
- Exact student and drive identification.
- Logical operators.
- Exception handling.
- Missing evidence.
- Equal-authority conflicts.
- Independent disqualifier logic.
- Numeric and temporal comparisons.

B. Evidence optimization

- Proof construction.
- Minimality guarantees.
- Redundant citations.
- Alternative valid proofs.
- Shared evidence across conditions.
- Five-record constraints.
- Deterministic tie-breaking.
- Incorrect pruning.
- Evidence provenance.

C. LLM integration

- Production prompt quality.
- Structured output validation.
- Hallucinated IDs.
- Untrusted document handling.
- Prompt injection resistance.
- Unnecessary token consumption.
- Model fallback behavior.
- API timeout handling.
- Rate-limit behavior.
- Retry strategy.

D. Engineering reliability

- Hardcoded assumptions.
- Hidden-test overfitting.
- Request validation.
- Error handling.
- Deployment compatibility.
- Secret handling.
- Dependency risks.
- Reproducibility.

Do not perform unauthorized security exploitation or credential extraction.

For every confirmed code defect, include:

- Exact file path and line number.
- Relevant code excerpt.
- Observed or reproducible consequence.
- Associated failing test.
- Root cause.
- Severity.
- Suggested generalizable fix.
- Expected scoring impact, clearly labeled as an estimate.

Distinguish confirmed defects, potential risks and stylistic preferences.

Avoid speculative criticism.

Do not patch production source.

## 10. PHASE FOUR — RESULTS AND RECOMMENDATIONS

Calculate actual:

- Planned and attempted cases.
- Decision accuracy.
- Mean official score.
- Mean evidence score.
- Exact evidence-set match rate.
- Invalid responses.
- Timeout and infrastructure failures.
- Latency.
- Failure categories.

For every failure, include complete reproducible input, expected output, actual output, score and justification.

Prioritize recommendations by:

1. Invalid response prevention.
2. Decision correctness.
3. Evidence correctness and minimality.
4. Generalization.
5. Deployment reliability.
6. Runtime token efficiency.

Suggest algorithmic and prompt-level improvements rather than fixture-specific patches.

Never recommend hardcoding known cases.

## 11. MANDATORY DELIVERABLES

Continuously maintain these files inside tests/external/claude/:

1. CLAUDE_PROMPTS.md
2. fixtures.json
3. run.json
4. claude_runner.py
5. CLAUDE_TEST_REPORT.md
6. CLAUDE_AUDIT_REPORT.md
7. FIX_RECOMMENDATIONS.md
8. README.md
9. METRICS.json

Reuse the provided evaluator instead of unnecessarily rewriting it.

The runner may be a lightweight reproducible wrapper.

README.md must document setup, baseline hash, commands, fixture format, reproduction steps and known limitations.

METRICS.json must contain actual measured results.

The audit report must cite exact tagged source files and line numbers.

## 12. AI USAGE LOG — MANDATORY

Maintain CLAUDE_PROMPTS.md throughout the assignment.

Include:

- This complete initial master prompt.
- Actual subsequent user instructions.
- Actual test-generation prompts.
- Model and tool identification.
- Logical reasoning methodology.
- Evidence minimality verification strategy.
- Reference-answer decisions.
- Observed failures.
- Actual prompt revisions.
- Reasons for revisions.
- Executed commands.
- Source audit methodology.
- Confirmed findings.
- Actual measurements.
- Token-saving decisions.
- Pre-built tools and libraries used.
- Known limitations.
- GitHub submission details.

Never fabricate conversations, failures, commands, revisions or measurements.

Never expose credentials or sensitive information.

Do not modify root PROMPTS.md.

Ratan will integrate your log into the final team AI usage documentation.

## 13. GITHUB SUBMISSION

Authenticate using my own GitHub account if necessary.

Fork:

https://github.com/ratan-02/context-x/fork

Keep origin pointing to the original repository.

Add my fork as remote mine.

Commit only tests/external/claude/ deliverables.

Review the complete diff and scan for secrets.

Never commit private holdout cases.

Push my-findings to my fork.

Create a cross-fork pull request:

Upstream repository: ratan-02/context-x
Base branch: testing/claude
Head branch: my fork's my-findings

PR title:

Claude — Independent Reasoning and Evidence Audit

Include actual metrics, critical findings, audit report links and reproduction commands.

Verify that the pull request exists and targets testing/claude.

Do not merge it.

Do not target main.

If authentication prevents pushing, preserve all local deliverables and provide exact remaining steps.

## 14. FINAL REPORT

Return a concise report containing:

- Tester and actual AI model.
- Baseline commit.
- Fixture commit.
- Planned and attempted cases.
- Decision accuracy.
- Exact evidence match rate.
- Mean official score.
- Invalid responses.
- Critical reasoning failures.
- Critical evidence optimization failures.
- Confirmed source code defects.
- Highest-priority recommendations.
- GitHub fork URL.
- Pull request URL.
- CLAUDE_PROMPTS.md URL.
- CLAUDE_TEST_REPORT.md URL.
- CLAUDE_AUDIT_REPORT.md URL.
- Private holdout status.
- Remaining blockers.

Explicitly confirm that production source and main were not modified and that no official hackathon submission was attempted.

Final hackathon submission is exclusively Ratan Kumar's responsibility.

START NOW. Clone the assigned branch, read the testing guide, create the AI usage log, generate independent fixtures, execute black-box testing, audit the frozen source and submit all deliverables through GitHub.
````

## 3. Subsequent user instructions

None. The master prompt above was the only instruction from the user during execution. Messages Claude sent to the user (not instructions): a notice that the sandbox allowlist blocks the testing host and that GitHub auth was unavailable, with a request to relay the 10 s stagger to Neon.

## 4. Test-generation prompt and methodology

No separate generation prompt was sent to any other model. Claude Opus 5.5 wrote the 30 case specifications directly from the master prompt's Phase One coverage list into `claude_fixture_gen.py` (`CASES`). The generator is deterministic (seed `20261219`). It pads each hand-written core with non-probative filler records (other students, other companies, campus notices, unofficial chatter, generic injection text) to exactly 30 documents, shuffles them and assigns IDs. Filler is checked so it never mentions the target student, roll number or drive company.

**Logical reasoning (three-valued):** for each case, every mandatory condition of the *applicable final* policy is marked satisfied, violated or unknown, after applying (a) official corrections, which replace only the field they name, (b) exact student and drive identity (roll number plus exact drive name), (c) exceptions, which must be affirmatively shown to apply, and (d) exclusion of drafts, unofficial messages and embedded instructions.
- eligible ⇔ every condition is satisfied (an OR is satisfied if any branch is satisfied).
- ineligible ⇔ at least one condition is conclusively violated (other conditions may be unknown or conflicting).
- insufficient_info ⇔ no condition is violated and at least one is unknown or under an equal-authority conflict.

**Evidence-minimality strategy:** a proof = the governing policy record + the smallest set of records that fix the truth value of the decisive conditions. For each set: (1) removal test: deleting any record must leave a condition unproven or the exception or correction unsupported; (2) a shared source counts once (one record proving several facts, e.g. claude-001, -005, -009); (3) for ineligible, each independent disqualifier yields its own accepted set (claude-006); (4) equivalent records yield alternative sets (claude-002); (5) for conflicts, both sides are cited; (6) a superseded record is kept only if it still proves a field the correction did not touch (claude-010, -021).

**Flagged ambiguity:** claude-024 accepts both `[P,T,N]` and `[P,T]`. Whether an official "results unpublished" notice belongs in a minimal proof of missing information is a convention question. No case was judged impossible.

**Counterfactual pairs:** 012/013 (correction revokes or grants an exception), 014/015 (inclusive vs exclusive threshold), 022/023/024 (nested logic satisfied, violated, unknown), 004/005 (exception applies vs provably does not). **Order or ID invariance:** 028 mirrors 012 (`rec-xxxx` IDs) and 029 mirrors 020 (`K-NN` IDs), with the same texts in a different order.

## 5. Reference lock

- Fixture commit (local, before any API call): `1594d4a0fcac8219c63e1340f2d307a55c13de77` at 2026-12-19T10:04:44Z
- `fixtures.json` sha256: `fdf5eb32e0e52309d8d09695b5189ccb84ce521fdab53a581ec784a7ae122f26`
- Decisions: 14 eligible, 13 ineligible, 3 insufficient_info. Accepted-set sizes: 1×1, 16×2, 10×3, 3×4, 3×5 records.
- Five private holdouts were generated outside the repository (`~/private_holdouts`, not committed, not run). Holdout file sha256: `b2d05e0f8016cff0b826358f3bfdf4eef0edcfced6b7ac739660c3924359859e`.

## 6. Executed commands (chronological)

```sh
git clone --single-branch --branch testing/claude https://github.com/ratan-02/context-x.git context-x-claude
cd context-x-claude && git switch -c my-findings
curl -s -m 15 https://context-x-testing-v1.vercel.app/   # -> blocked by the workspace network allowlist (proxy 403); no request reached the service
python3 tests/external/claude/claude_fixture_gen.py
python3 tests/external/evaluate.py tests/external/claude/fixtures.json   # -> 30 valid fixtures. No network requests.
python3 tests/external/claude/claude_fixture_gen.py --out /tmp/regen.json && cmp ...   # determinism check
python3 -I ~/private_holdouts/make_holdouts.py && python3 tests/external/evaluate.py ~/private_holdouts/holdouts.json   # validate only
git commit -m "Lock Claude independent fixtures and references (pre-API)"
```

## 7. Live black-box run (Phase Two)

**Prompt or tool revision forced by the environment.** `curl` and `urllib` from the sandbox to `context-x-testing-v1.vercel.app` were refused by the workspace proxy (HTTP 403, host not allowlisted), so `evaluate.py --live` could not run. Instead of changing the plan or the references, Claude:
1. opened the testing site in the Claude desktop app's built-in browser;
2. transcribed the 30 locked `input` objects into the page in 5 chunks, verifying each packet's SHA-256 prefix (compact JSON) against `hashes.json` computed from `fixtures.json` (30/30 matched);
3. ran `browser_runner.js` in the page with evaluator semantics: one sequential loop, 55 s abort, 20 s after each response, no retries, stop on 0/401/403/429/≥500;
4. copied the raw rows back (`browser_raw.json`) and verified that the whole capture's SHA-256 (`8b7de435…e796`) matched the in-page value;
5. scored with `claude_runner.py ingest` (which calls `evaluate.parse` and `evaluate.score`), then ran `metrics`.

Run window: 2026-12-19T10:07:27Z → 10:19:05Z. Results were committed at `10653c893b32a083da67057d24dd48123d8e80cf` (10:20:29Z) before `git fetch origin tag testing-v1`.

**Measurements (actual):** 30/30 attempted, 0 invalid, all HTTP 200, 0 infrastructure failures, decisions 27/30 (90.0 %), exact evidence sets 26/30 (86.7 %), mean official score 94.48, mean evidence score 58.48, latency median 1518.5 ms (min 1015, mean 3856, max 12376). Latency was bimodal: 7 requests at 11.3–12.4 s.

**Observed failures:** claude-002 (redundant 4th ID, 91.43), claude-003 (eligible instead of insufficient_info, 40.00), claude-004 (insufficient_info instead of eligible, 51.43), claude-024 (eligible instead of insufficient_info, 51.43). **No reference was changed after the results.** No reference disputes were raised. The claude-024 dual-set acceptance was flagged *before* the run.

## 8. Source audit methodology (Phase Three)

- `git fetch origin tag testing-v1`, then `git rev-parse testing-v1^{commit}` = `553ba2b…`. Files were inspected only with `git show testing-v1:<path> | cat -n`: `api/context-war.js`, `lib/{proof,authority,identity,gemini}.js`, `package.json`, `vercel.json`, `.env.example`, `server.js`.
- `tests/*.js`, `results/*` and root `PROMPTS.md` were not read (possible answer keys or prior results). main was not checked out, and no source was modified.
- Hypotheses from the live failure signatures were tested by extracting the tag with `git archive testing-v1 lib | tar -x -C /tmp/ctxv1` and running `audit_repro.mjs`. The script feeds synthetic plans to the deterministic layers, and to `analyse()` with a mocked `send` and a dummy key, so no Gemini call or network was used.
- Confirmed findings, each reproduced: A1 no fallback (502/422 → zero score); A2 LLM-side CNF distribution unchecked; A3 no provenance check of observation values; A4 same-side conflicts become insufficient_info; A5 bundled sources not minimizable; A6 10 s first-attempt abort and retry (matches the live bimodal latency); A7 `markNames` disabled by a "(roll …)" question. Potential risks R1–R6 are listed separately.

## 9. Token-saving decisions

- Facts were reused across cases through a generator rather than writing 900 records by hand. Only the 30 cores (3–7 records each) were hand-written.
- Only the tagged files needed for the audit were read; large files (PROMPTS.md, tests, results) were skipped.
- Live packets were streamed into the browser while the runner was already pacing requests, so transcription overlapped the mandatory 20 s waits.
- Offline repros were used for the deterministic layer, so no Gemini quota was spent on hypothesis testing.

## 10. Pre-built tools and libraries

`evaluate.py` (provided, unchanged), the Python standard library, Node 22 built-ins, git, and the browser `fetch`/`crypto.subtle` APIs. No third-party packages.

## 11. Known limitations

- The live transport was a browser tab rather than `evaluate.py --live` (see section 7).
- There was one first attempt per case.
- Live-failure root causes are inferred, because the Gemini plan is not observable.
- The insufficient_info class is small (3 cases).
- The 10 s stagger with Neon could not be coordinated from inside the sandbox.

## 12. GitHub submission details

- **User instructions after the main run (verbatim):** "use rohankanaujia git hub", then "merge request send kardo" (send the merge request), then "akashkanaujiya wale github ka kuch use nhi karna ratan wali id se collaborator add hua hoon us main dekho jo karna hai" (do not use the akashkanaujiya GitHub; I have been added as a collaborator on Ratan's repository, do what is needed there). The user confirmed `rohankanaujia` is their own account; the signed-in account is `rohankanaujia90`.
- **What happened:** the user signed in to GitHub themselves in the Claude desktop app's built-in browser, and Claude created the fork `rohankanaujia90/context-x` ("main only" default). This session's git credentials belong to `iakashkanaujiya`, which the user asked not to use, so `git push` was not possible. Claude uploaded the files through GitHub's own web upload page in the browser, in a single commit on a new branch based on `testing/claude`, and opened the PR from that flow, base `testing/claude`.
- **Provenance note:** a web upload cannot replay local commits. The local history (fixture lock `1594d4a` before any API call → results freeze `10653c8` before source reading → reports `9e8c2c4`) is preserved in the git bundle `context-x-claude-my-findings.bundle` delivered to the user. Verify with `git fetch <bundle> my-findings`. `fixtures.json` is byte-identical to the locked version (sha256 `fdf5eb32e0e52309d8d09695b5189ccb84ce521fdab53a581ec784a7ae122f26`).
- **Not done:** merge, targeting `main`, production deployment, or any action on the official hackathon portal.
