// Read-only reproductions of audit findings against the tagged baseline (testing-v1 @ 553ba2b).
// No Gemini call, no network, no source modification. The LLM plan is supplied synthetically so the
// deterministic layers (lib/proof.js, lib/authority.js, lib/identity.js, lib/gemini.js) can be exercised.
//
//   git archive testing-v1 lib | tar -x -C /tmp/ctxv1 && echo '{"type":"module"}' > /tmp/ctxv1/package.json
//   node tests/external/claude/audit_repro.mjs /tmp/ctxv1
import { pathToFileURL } from 'node:url'
import path from 'node:path'

const base = process.argv[2] || '/tmp/ctxv1'
const imp = (p) => import(pathToFileURL(path.join(base, p)).href)
const { prove } = await imp('lib/proof.js')
const { markNames } = await imp('lib/identity.js')
const { analyse } = await imp('lib/gemini.js')

const D = (...t) => t.map((text, i) => ({ id: 'D' + (i + 1), text }))
const run = (name, fn) => {
  let out
  try { out = fn() } catch (e) { out = { thrown: e.constructor.name, status: e.status, message: e.message } }
  console.log(JSON.stringify({ name, out }))
}
const obs = (value, ...sources) => ({ value, rank: 2, sources })

// F1: same-side conflict -> insufficient_info although every reported value passes the test.
const docs1 = D('FINAL policy: CGPA at least 7.0.', 'Registrar (official): A, CGPA 7.8.', 'Registrar (official): A, CGPA 8.1.')
run('F1 same-side conflict (7.8 vs 8.1, need >=7.0)', () =>
  prove({ clauses: [{ policy: [1], any: [{ field: 'cgpa', op: '>=', target: 7, observations: [obs(7.8, 2), obs(8.1, 3)] }] }] }, docs1))

// F1b: same-side conflict on a violated test -> insufficient_info instead of ineligible.
run('F1b same-side conflict (6.1 vs 6.4, need >=7.0)', () =>
  prove({ clauses: [{ policy: [1], any: [{ field: 'cgpa', op: '>=', target: 7, observations: [obs(6.1, 2), obs(6.4, 3)] }] }] }, docs1))

// F2: proof needing 6 records -> HTTP 422 (invalid response, zero score) instead of best-effort answer.
const docs2 = D('FINAL policy part 1', 'FINAL policy part 2', 'fact a', 'fact b', 'fact c', 'fact d')
run('F2 eligible proof needing 6 records', () =>
  prove({ clauses: [
    { policy: [1, 2], any: [{ field: 'a', op: '=', target: 1, observations: [obs(1, 3)] }] },
    { policy: [1, 2], any: [{ field: 'b', op: '=', target: 1, observations: [obs(1, 4)] }] },
    { policy: [1, 2], any: [{ field: 'c', op: '=', target: 1, observations: [obs(1, 5)] }] },
    { policy: [1, 2], any: [{ field: 'd', op: '=', target: 1, observations: [obs(1, 6)] }] },
  ] }, docs2))

// F3: observation values are never checked against the cited source text (fabricated value accepted).
const docs3 = D('FINAL policy: rank within top 500 in CodeSprint 2026.', 'CodeSprint organisers: final ranks have not been published.')
run('F3 value absent from cited source still proves eligibility', () =>
  prove({ clauses: [{ policy: [1], any: [{ field: 'rank', op: '<=', target: 500, observations: [obs(300, 2)] }] }] }, docs3))

// F4 (mechanism for claude-002): corroborating records bundled in one observation are cited together.
const docs4 = D('FINAL policy: paper accepted.', 'Library register: paper accepted.', 'Dean letter: paper accepted.')
run('F4a bundled sources [2,3] in one observation', () =>
  prove({ clauses: [{ policy: [1], any: [{ field: 'paper', op: '=', target: 1, observations: [obs(1, 2, 3)] }] }] }, docs4))
run('F4b same facts as separate observations', () =>
  prove({ clauses: [{ policy: [1], any: [{ field: 'paper', op: '=', target: 1, observations: [obs(1, 2), obs(1, 3)] }] }] }, docs4))

// F5 (mechanism for claude-003/024): a mis-distributed nested condition is accepted as-is.
const docs5 = D('FINAL policy: CGPA >= 8.5, or CGPA >= 7.0 and an accepted paper.', 'Registrar: CGPA 7.9.', 'Notice A: paper accepted.', 'Notice B: paper rejected.')
const paper = { field: 'paper', op: '=', target: 1, observations: [obs(1, 3), obs(0, 4)] }
const cg = (t) => ({ field: 'cgpa', op: '>=', target: t, observations: [obs(7.9, 2)] })
run('F5a flattened OR [cgpa>=8.5, cgpa>=7.0, paper]', () =>
  prove({ clauses: [{ policy: [1], any: [cg(8.5), cg(7), paper] }] }, docs5))
run('F5b correct CNF (cgpa>=8.5 OR cgpa>=7.0) AND (cgpa>=8.5 OR paper)', () =>
  prove({ clauses: [{ policy: [1], any: [cg(8.5), cg(7)] }, { policy: [1], any: [cg(8.5), paper] }] }, docs5))

// F6: identity disambiguation is skipped when the question contains a roll number in parentheses.
const people = [{ id: 'D1', text: 'Registrar: Meera Iyer Sharma has CGPA 6.1.' }]
run('F6a markNames with "(roll ...)" in question', () => markNames('Does Meera Iyer (roll 21CS044) qualify for the X drive?', people)[0].text)
run('F6b markNames without roll number', () => markNames('Does Meera Iyer qualify for the X drive?', people)[0].text)

// F7: a single malformed LLM reply (or any prove() failure) becomes a non-200 response; no fallback.
process.env.GEMINI_API_KEY = 'dummy-not-a-real-key'
const fakeSend = (text) => async () => ({ status: 200, ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) })
const input = { case_id: 'x', question: 'Does A qualify?', documents: docs1 }
for (const [label, text] of [['truncated JSON', '{"clauses":[{"policy":[1],"any":['], ['out-of-range position', '{"clauses":[{"policy":[99],"any":[{"field":"cgpa","op":">=","target":7,"observations":[]}]}]}']]) {
  const stats = {}
  try { await analyse(input, { send: fakeSend(text), stats }); console.log(JSON.stringify({ name: 'F7 ' + label, out: 'ok' })) }
  catch (e) { console.log(JSON.stringify({ name: 'F7 ' + label, out: { status: e.status, message: e.message, gemini_calls: stats.calls } })) }
}

// F8: first Gemini attempt is aborted at 10 s and retried (second billed call); total ~10 s + second call.
{
  const stats = {}
  let n = 0
  const slowThenFast = async (url, init) => {
    n++
    if (n === 1) return new Promise((_, rej) => init.signal.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'TimeoutError' }))))
    return fakeSend(JSON.stringify({ clauses: [{ policy: [1], any: [{ field: 'cgpa', op: '>=', target: 7, observations: [obs(8.1, 3)] }] }] }))()
  }
  const t0 = Date.now()
  const keepAlive = setInterval(() => {}, 1000) // AbortSignal.timeout timers do not hold the event loop
  const out = await analyse(input, { send: slowThenFast, stats })
  clearInterval(keepAlive)
  console.log(JSON.stringify({ name: 'F8 first call times out, retry succeeds', out, gemini_calls: stats.calls, elapsed_ms: Date.now() - t0 }))
}
