import test from 'node:test'
import assert from 'node:assert/strict'
import { markNames } from '../lib/identity.js'
import { prove } from '../lib/proof.js'
import { challenge, blind, reserve } from './challenge.js'
import { valid, normalize } from '../lib/proof.js'
const observation = (source, value, rank = 2) => ({
  sources: [source],
  value,
  rank,
})
const clause = (policy, field, target, observations, op = '>=') => ({
  policy,
  any: [{ field, target, observations, op }],
})
const solve = (texts, ...clauses) =>
  prove(
    { clauses },
    texts.map((text, i) => ({ id: String(i + 1), text })),
  )
test('distinguish longer name without mutating input or deleting adjacent facts', () => {
  const docs = [
    { text: 'Ana Sen Roy has a waiver. Ana Sen has none.' },
    { text: 'Ana Sen Attendance is 76%.' },
  ]
  const marked = markNames('Is Ana Sen eligible for V?', docs)
  assert.equal(
    marked[0].text,
    '[different student: Roy] has a waiver. Ana Sen has none.',
  )
  assert.equal(marked[1].text, docs[1].text)
  assert.match(docs[0].text, /Ana Sen Roy/)
})
test('unchanged count needs original fact', () => {
  const texts = [
    'Final: attendance >=80 and no backlogs',
    'Zero active backlogs',
    'Official correction: attendance 84%. Backlog count unchanged.',
  ]
  const out = solve(
    texts,
    clause([1], 'attendance', 80, [observation(3, 84, 3)]),
    clause(
      [1],
      'active_backlogs',
      0,
      [observation(2, 0), observation(3, 0, 3)],
      '=',
    ),
  )
  assert.deepEqual(out, { decision: 'eligible', evidence: ['1', '2', '3'] })
})
test('unchanged alone is missing', () =>
  assert.equal(
    solve(
      ['Final: GPA >= 6', 'GPA unchanged.'],
      clause([1], 'GPA', 6, [observation(2, 7, 3)]),
    ).decision,
    'insufficient_info',
  ))
test('explicit numerical supersession', () => {
  const rule = clause([1], 'GPA', 7, [
    observation(2, 8, 3),
    observation(3, 6.5, 3),
  ])
  assert.deepEqual(
    solve(
      [
        'Final GPA minimum 7',
        'Correction GPA 8',
        'Official correction replacing 8.0 with GPA 6.5',
      ],
      rule,
    ),
    { decision: 'ineligible', evidence: ['1', '3'] },
  )
  assert.equal(
    solve(
      [
        'Final GPA minimum 7',
        'Correction GPA 8',
        'Official correction GPA 6.5',
      ],
      rule,
    ).decision,
    'insufficient_info',
  )
})
test('conflicting final minimums stay unknown unless another requirement fails', () => {
  const texts = [
    'Final attendance minimum 76',
    'Final attendance minimum 82',
    'Attendance 79',
    'Final credits minimum 100',
    'Credits 90',
  ]
  const rules = [76, 82].map((t) =>
    clause([1, 2], 'attendance', t, [observation(3, 79)]),
  )
  assert.deepEqual(solve(texts, ...rules), {
    decision: 'insufficient_info',
    evidence: ['1', '2'],
  })
  assert.deepEqual(
    solve(texts, ...rules, clause([4], 'credits', 100, [observation(5, 90)])),
    { decision: 'ineligible', evidence: ['4', '5'] },
  )
})
test('an upper bound is independent of a lower bound', () => {
  const facts = [observation(3, 85)]
  assert.equal(
    solve(
      ['Final minimum score 75', 'Final maximum score 80', 'score 85'],
      clause([1], 'score', 75, facts),
      clause([2], 'score', 80, facts, '<='),
    ).decision,
    'ineligible',
  )
})
test('standalone policy correction replaces threshold source', () => {
  const out = solve(
    [
      'Final GPA >= 7',
      'Official correction for N drive: minimum GPA is now 8.',
      'GPA 7.5',
    ],
    clause([1, 2], 'GPA', 8, [observation(3, 7.5)]),
  )
  assert.deepEqual(out, { decision: 'ineligible', evidence: ['2', '3'] })
})
test('each new challenge packet has 30 unique records and valid reference sets', () => {
  for (const { input, decision, sets } of [
    ...challenge,
    ...blind,
    ...reserve,
  ]) {
    assert.equal(normalize(input).documents.length, 30)
    for (const evidence of sets)
      assert(valid({ decision, evidence }, input.documents))
  }
})
test('student corrections cannot masquerade as policy sources', () => {
  const texts = [
    'Final policy: at least 80 credits',
    'Official correction: Ria holds 71 credits.',
    'Official correction replacing 71 credits: Ria holds 82 credits.',
  ]
  const rule = clause([1, 2, 3], 'credits', 80, [
    observation(2, 71, 3),
    observation(3, 82, 3),
  ])
  assert.deepEqual(solve(texts, rule), {
    decision: 'eligible',
    evidence: ['1', '3'],
  })
})
test('a correction with an explicit exception remains a policy source', () => {
  const texts = [
    'Final policy: GPA >= 8',
    'Official correction: Ria is exempt from the GPA requirement.',
  ]
  const rule = clause([1, 2], 'exemption', 1, [observation(2, 1, 3)], '=')
  assert.deepEqual(solve(texts, rule), {
    decision: 'eligible',
    evidence: ['1', '2'],
  })
})
test('same office has equal authority on competing assertions', () => {
  const rule = clause(
    [1],
    'portfolio',
    1,
    [observation(2, 1, 1), observation(3, 0, 2)],
    '=',
  )
  assert.equal(
    solve(
      [
        'Final: portfolio required',
        'Office: Ray has a portfolio.',
        'Office: Ray has no portfolio.',
      ],
      rule,
    ).decision,
    'insufficient_info',
  )
})
test('date operators respect strict and inclusive policy wording', () => {
  for (const [cue, op, expected] of [
    ['before', '<=', 'ineligible'],
    ['on or before', '<', 'eligible'],
    ['by', '<', 'eligible'],
    ['after', '>=', 'ineligible'],
    ['on or after', '>', 'eligible'],
  ]) {
    const rule = clause(
      [1],
      'application_date',
      20281212,
      [observation(2, 20281212)],
      op,
    )
    assert.equal(
      solve(
        ['Apply ' + cue + ' 12 December 2028.', 'Applied on 12 December 2028'],
        rule,
      ).decision,
      expected,
    )
  }
})
