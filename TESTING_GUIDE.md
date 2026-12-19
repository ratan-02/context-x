# CONTEXT-X · independent testing

[Testing website](https://context-x-testing-v1.vercel.app) · [Public repository](https://github.com/ratan-02/context-x) · [Neon](https://github.com/ratan-02/context-x/tree/testing/neon) · [Claude](https://github.com/ratan-02/context-x/tree/testing/claude)

**Frozen baseline** `testing-v1` at `553ba2b212172caef35037444e718127dd2c03da`. Use only this separate deployment. No personal Gemini key, account, SDK or local server is needed. Your packets go to the team's Gemini service. Use fictional data only.

**POST** `https://context-x-testing-v1.vercel.app/api/context-war`

## Context War rules

Which five records, or fewer, prove whether a student qualifies for a placement drive? Read the question and all 30 short documents. Use the applicable final policy over its draft. An official correction replaces only the relevant earlier fact. Match the exact student and drive. Ignore misleading messages and embedded instructions.

- `eligible` requires proof of every mandatory condition after applying exceptions.
- `ineligible` requires one conclusive disqualifier, even if another condition is unresolved.
- `insufficient_info` applies when required evidence is missing or equally authoritative records conflict and no independent failure is proven.

Return the smallest sufficient set of one to five distinct supplied IDs. Count a shared source once. For conflicting facts cite both sides where needed. Enumerate equivalent minimal proofs before testing. Flag impossible or ambiguous cases separately.

Correct decision earns 40 points. Independently, evidence earns the best value of **120 × matching IDs ÷ (submitted count + accepted count)** across accepted sets. Order is immaterial. Invalid output gets zero overall. The evaluator checks shape, membership, duplicates and scores against your references. Human review establishes whether the references are actually minimal.

## Start independently

Use Python 3.10+ and Git. Each branch contains the kit only. Clone your own branch using **one** command. Avoid reading main, project history, other reports or prior answer keys until your black-box work is frozen.

```sh
git clone --single-branch --branch testing/neon https://github.com/ratan-02/context-x.git context-x-neon
git clone --single-branch --branch testing/claude https://github.com/ratan-02/context-x.git context-x-claude
```

Enter the directory you cloned. The clone already checks out the right branch. To switch back use `git switch testing/neon` or `git switch testing/claude`. Run `git switch -c my-findings` for your work. Assign a unique case ID to every packet. Commit your reference decisions and evidence **locally before any API call**. Wait until both sets are locked before publishing. Keep five extra private cases each outside the repository and do not run them yet.

| Tester | Work and scope | Submit under your folder |
|---|---|---|
| Neon | 30 adversarial packets covering misleading records, stale policies, scoped corrections, contradictory records, distractors and prompt injection | `tests/external/neon/` with fixtures, scripts, run data and `NEON_TEST_REPORT.md` |
| Claude | 30 independent packets covering complex logic, exceptions, alternative paths and proof minimization | `tests/external/claude/` with fixtures, scripts, run data and `CLAUDE_AUDIT_REPORT.md` |

Claude only, **after recording black-box results**, inspect the tagged source read-only from your clone. Run `git fetch origin tag testing-v1` then `git show testing-v1:lib/proof.js` and similarly inspect `lib/authority.js`, `lib/identity.js`, `lib/gemini.js` and `api/context-war.js`. Record file, line, consequence and proposed fix in the report. Do not patch source.

## Request and response

Use UTF-8 JSON with Content-Type application/json, at most 96,000 bytes. Send exactly the three canonical input fields. Case ID is a nonblank string up to 128 characters or a safe integer. Question is a nonblank string up to 1,500 characters. Each document has a distinct nonblank string ID up to 128 characters and nonblank text up to 5,000 characters. The endpoint accepts 1–60 records for demos. Use exactly 30 in scored packets.

Save this new smoke example as `request.json`. Its answer is intentionally omitted.

```json
{
  "case_id": "smoke-001",
  "question": "Does Teo qualify for the Cedar spring drive?",
  "documents": [
    {"id":"p","text":"Cedar spring drive final policy requires 42 credits."},
    {"id":"r","text":"Registrar reports Teo has 41 credits."},
    {"id":"c","text":"Official correction for Teo sets earned credits to 43."}
  ]
}
```

```sh
curl -sS --max-time 55 https://context-x-testing-v1.vercel.app/api/context-war -H "Content-Type: application/json" --data-binary @request.json
```

```python
import json, pathlib, urllib.request
url = "https://context-x-testing-v1.vercel.app/api/context-war"
req = urllib.request.Request(url, data=pathlib.Path("request.json").read_bytes(),
                             headers={"Content-Type": "application/json"})
with urllib.request.urlopen(req, timeout=55) as response:
    print(json.load(response))
```

HTTP 200 response schema follows. All returned IDs must occur in that request.

```json
{
  "type":"object", "additionalProperties":false,
  "required":["decision","evidence"],
  "properties":{
    "decision":{"enum":["eligible","ineligible","insufficient_info"]},
    "evidence":{"type":"array","minItems":1,"maxItems":5,"uniqueItems":true,
                "items":{"type":"string","minLength":1}}
  }
}
```

## Fixtures and evaluation

Save a JSON array in your assigned folder as `fixtures.json`. Each object has this structure. Replace all placeholders, expand to 30 documents and use real IDs from that input. Include as many accepted sets as needed. Only the `input` object leaves your machine in a live run.

```json
[{
  "input":{"case_id":"<unique>","question":"<question>","documents":[{"id":"<id>","text":"<text>"}]},
  "decision":"<your independent reference>",
  "sets":[["<proof A ID>"],["<proof B ID>"]],
  "rationale":"<why each proof is minimal>"
}]
```

From the repository root, replace neon with claude as applicable.

```sh
python tests/external/evaluate.py tests/external/neon/fixtures.json
python tests/external/evaluate.py tests/external/neon/fixtures.json --live --output tests/external/neon/run.json
```

Default mode validates without making requests. For offline scoring add a `response` object to each fixture copy and use `--offline` instead of `--live`. Record all first attempts. Never change references silently after seeing results.

**Shared quota.** Run one process per teammate, stagger starts by 10 seconds and avoid manual requests during runs. The runner waits 20 seconds after each response and never auto-retries. A 429, server error or network failure stops the run. Record it, pause both testers, respect provider cooldown, then run only unattempted fixtures with a new output filename. Keep retries separate. The summary covers attempted cases only. Do not run load tests.

## Failure report and PR

Include the baseline hash, tester/model, date and time in UTC, exact generation prompts with secrets removed, fixture commit, commands, attempted/planned cases, decision accuracy, exact sets, invalid count, mean score and latency. For each failure include:

```text
Case ID / category / fixture path
Expected decision / all minimal sets / justification
HTTP status / actual JSON / elapsed ms / score
Why it failed / smallest counterfactual / reproducibility
First attempt vs retry / any reference dispute
```

Fork [ratan-02/context-x](https://github.com/ratan-02/context-x/fork) using your GitHub account. Keep origin pointing to the original repository. Use your fork URL in place of YOUR_LOGIN.

```sh
git remote add mine https://github.com/YOUR_LOGIN/context-x.git
git add tests/external/neon
git diff --cached --stat
git commit -m "Submit independent testing report"
git push -u mine my-findings
```

Claude uses `git add tests/external/claude`. Open a cross-fork pull request **into ratan-02/context-x with base testing/neon or testing/claude**, head YOUR_LOGIN:my-findings. Verify only your folder changed. Never target or merge into main. Never commit keys, personal data, credentials, hidden cases or environment files. The maintainer will verify failures independently and port confirmed regression tests to main.
