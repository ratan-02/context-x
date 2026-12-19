import test from 'node:test'
import assert from 'node:assert/strict'
import { normalize, valid, prove } from '../lib/proof.js'
import { analyse } from '../lib/gemini.js'
import handler from '../api/context-war.js'
import { dev, holdout, fresh } from './cases.js'
import { score } from './score.js'
const { input } = dev[0]
const docs = Array.from({ length: 10 }, (_, i) => ({ id: 'case-' + (i + 1) }))
const obs = (source, value, rank = 2) => ({ sources: [source], rank, value })
const atom = (op, target, ...observations) => ({ op, target, observations })
const rule = (...any) => ({ policy: [1], any })
const solve = (...clauses) => prove({ clauses }, docs)
const grade = atom('>=', 7, obs(2, 7))
const clear = atom('=', 0, obs(3, 0))
const low = atom('>=', 7, obs(2, 6.99))
const unknown = atom('=', 1)
const conflict = atom('=', 1, obs(2, 1), obs(4, 0))
const result = (decision, ...ids) => ({
  decision,
  evidence: ids.map((i) => 'case-' + i),
})
test('demo without draft', () =>
  assert.deepEqual(
    prove(
      {
        clauses: [
          rule({ ...grade, observations: [obs(3, 7.2)] }),
          rule(atom('=', 0, obs(4, 0))),
        ],
      },
      input.documents,
    ),
    { decision: 'eligible', evidence: ['D1', 'D3', 'D5'] },
  ))
test('boundary', () =>
  assert.deepEqual(
    solve(rule(grade), rule(clear)),
    result('eligible', 1, 2, 3),
  ))
test('strict cutoff', () =>
  assert.equal(solve(rule({ ...grade, op: '>' })).decision, 'ineligible'))
test('counterfactual', () =>
  assert.deepEqual(solve(rule(low), rule(clear)), result('ineligible', 1, 2)))
test('missing', () =>
  assert.deepEqual(
    solve(rule(unknown), rule(grade)),
    result('insufficient_info', 1),
  ))
test('independent fail', () =>
  assert.deepEqual(
    solve(rule(low), rule(unknown), rule(conflict)),
    result('ineligible', 1, 2),
  ))
test('two official branches', () =>
  assert.deepEqual(solve(rule(conflict)), result('insufficient_info', 1, 2, 4)))
test('partial correction', () =>
  assert.deepEqual(
    solve(
      rule(atom('>=', 7, obs(2, 6), obs(4, 7, 3))),
      rule(atom('=', 0, obs(2, 0))),
    ),
    result('eligible', 1, 2, 4),
  ))
test('waiver', () =>
  assert.deepEqual(solve(rule(low, clear)), result('eligible', 1, 3)))
test('missing waiver', () =>
  assert.equal(solve(rule(low, unknown)).decision, 'insufficient_info'))
test('all alternatives fail', () =>
  assert.deepEqual(
    solve(rule(low, atom('=', 0, obs(3, 1)))),
    result('ineligible', 1, 2, 3),
  ))
test('global proof coverage', () =>
  assert.deepEqual(
    solve(
      rule(atom('=', 1, obs(2, 1), obs(4, 1))),
      rule(atom('=', 1, obs(3, 1), obs(4, 1))),
    ),
    result('eligible', 1, 4),
  ))
test('more than five irreducible', () =>
  assert.throws(
    () => solve(...[2, 3, 4, 5, 6].map((i) => rule(atom('=', 1, obs(i, 1))))),
    { status: 422 },
  ))
test('shuffle and rename', () =>
  assert.deepEqual(
    prove({ clauses: [{ policy: [2], any: [atom('=', 0, obs(1, 0))] }] }, [
      { id: 'X' },
      { id: 'P' },
    ]),
    { decision: 'eligible', evidence: ['X', 'P'] },
  ))
for (const invalid of [
  null,
  {},
  { clauses: [] },
  { clauses: [rule(atom('=', 1, obs(20, 1)))] },
  { clauses: [rule({ ...grade, op: '~' })] },
])
  test('reject invalid plan ' + JSON.stringify(invalid), () =>
    assert.throws(() => prove(invalid, docs)),
  )
for (const evidence of [
  [],
  ['D1', 'D1'],
  ['fake'],
  ['D1', 'D2', 'D3', 'D5', 'x', 'y'],
])
  test('reject invalid citations ' + evidence, () =>
    assert.equal(
      valid({ decision: 'eligible', evidence }, input.documents),
      false,
    ),
  )
test('invalid decision and extra field', () => {
  for (const out of [
    { decision: 'yes', evidence: ['D1'] },
    { decision: 'eligible', evidence: ['D1'], extra: true },
  ])
    assert.equal(score(out, dev[0]).score, 0)
})
test('official scoring', () => {
  const fixture = {
    ...dev[0],
    input: { ...input, documents: [...input.documents, { id: 'D4' }] },
  }
  for (const [evidence, expected] of [
    [['D1', 'D3', 'D5'], 100],
    [['D1', 'D3'], 88],
    [['D1', 'D2', 'D3', 'D4', 'D5'], 85],
  ])
    assert.equal(
      score({ decision: 'eligible', evidence }, fixture).score,
      expected,
    )
  assert.equal(
    score({ decision: 'ineligible', evidence: dev[0].sets[0] }, fixture).score,
    60,
  )
})
test('all synthetic packets have 30 unique records and valid reference sets', () => {
  for (const fixture of [...dev.slice(1), ...holdout, ...fresh]) {
    assert.equal(normalize(fixture.input).documents.length, 30)
    for (const evidence of fixture.sets)
      assert.equal(
        score({ decision: fixture.decision, evidence }, fixture).score,
        100,
      )
  }
})
test('aliases', () =>
  assert.deepEqual(
    normalize({
      caseId: 1,
      query: '?',
      records: [{ doc_id: 'x', content: 'abc' }],
    }).documents,
    [{ id: 'x', text: 'abc' }],
  ))
for (const [body, status] of [
  ['{', 400],
  [{}, 400],
  [{ ...input, documents: [input.documents[0], input.documents[0]] }, 400],
  ['x'.repeat(96001), 413],
])
  test('bad request ' + status, async () => {
    const res = { setHeader() {}, end() {} }
    await handler(
      { method: 'POST', headers: { 'content-type': 'application/json' }, body },
      res,
    )
    assert.equal(res.statusCode, status)
  })
process.env.GEMINI_API_KEY = 'test-only'
for (const [name, send, status] of [
  [
    'timeout',
    async () => {
      throw new DOMException('timeout', 'TimeoutError')
    },
    504,
  ],
  ['quota', async () => new Response(null, { status: 429 }), 429],
  ['malformed', async () => Response.json({}), 502],
  ['service', async () => new Response(null, { status: 503 }), 502],
])
  test(name, async () => {
    const stats = {}
    await assert.rejects(analyse(input, { send, stats }), { status })
    assert.equal(stats.calls, ['service', 'timeout'].includes(name) ? 2 : 1)
  })

test('one timeout then recovery with a new request signal', async () => {
  let firstSignal
  const stats = {}
  const send = async (_, options) => {
    if (!firstSignal) {
      firstSignal = options.signal
      throw new DOMException('timeout', 'TimeoutError')
    }
    assert.notEqual(options.signal, firstSignal)
    const text = JSON.stringify({ clauses: [rule(grade)] })
    return Response.json({ candidates: [{ content: { parts: [{ text }] } }] })
  }
  assert.equal((await analyse(input, { send, stats })).decision, 'eligible')
  assert.equal(stats.calls, 2)
})
