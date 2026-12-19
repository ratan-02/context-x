import { score } from './score.js'
import { writeFileSync } from 'node:fs'
import { normalize, valid } from '../lib/proof.js'
import assert from 'node:assert/strict'
import * as suites from './challenge.js'
const [suite = 'challenge', tag = 'repeat', source = 'live'] =
  process.argv.slice(2)
const fixtures = suites[suite]
assert(Array.isArray(fixtures) && /^[a-z0-9-]+$/.test(tag))
const url = 'https://context-x-iota.vercel.app/api/context-war'
const rows = []
for (const fixture of fixtures) {
  const { input, decision, sets } = fixture
  assert.equal(normalize(input).documents.length, 30)
  for (const evidence of sets)
    assert(valid({ decision, evidence }, input.documents))
  const start = Date.now()
  let out, status
  try {
    if (source === 'local') {
      const { analyse } = await import('../lib/gemini.js')
      out = await analyse(input)
      status = 200
    } else {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(50000),
      })
      status = r.status
      if (r.ok) out = await r.json()
    }
  } catch (e) {
    status = e.status || 0
  }
  const ms = Date.now() - start
  const row = {
    id: input.case_id,
    status,
    ms,
    ...score(out, fixture),
    ...(valid(out, input.documents) ? { out } : {}),
  }
  rows.push(row)
  console.log(
    row.id,
    status,
    row.score,
    ms,
    ...[decision, out?.decision],
    out?.evidence?.map((id) =>
      input.documents.find((d) => d.id === id)?.text.slice(0, 32),
    ),
  )
  if (rows.length < fixtures.length)
    await new Promise((done) => setTimeout(done, status === 429 ? 18000 : 5600))
}
const mean = Object.fromEntries(
  ['score', 'correct', 'exact', 'evidence', 'invalid', 'ms'].map((k) => [
    k,
    rows.reduce((s, r) => s + r[k], 0) / rows.length,
  ]),
)
console.log(mean)
writeFileSync(
  'results/' + source + '-' + suite + '-' + tag + '.json',
  JSON.stringify(
    { suite, tag, endpoint: source === 'local' ? source : url, mean, rows },
    null,
    2,
  ) + '\n',
)
