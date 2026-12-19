import test from 'node:test'
import assert from 'node:assert/strict'
import { markNames } from '../lib/identity.js'
import { prove } from '../lib/proof.js'
import { analyse } from '../lib/gemini.js'
import { unseen } from './unseen.js'
import { normalize, valid } from '../lib/proof.js'

const D = (...t) => t.map((text, i) => ({ id: 'D' + (i + 1), text }))
const obs = (value, source, rank = 2, quote) => ({
  sources: Array.isArray(source) ? source : [source],
  rank,
  value,
  ...(quote !== undefined ? { quote } : {}),
})

test('markNames supports roll number in question and masks different student ID with same name', () => {
  const docs = D(
    'Registrar: Meera Iyer Sharma has CGPA 6.1.',
    'Official correction: Meera Iyer, roll 21CS099, has CGPA 9.2.',
    'Registrar: Meera Iyer (roll 21CS044) has CGPA 7.8.',
  )
  const out = markNames('Does Meera Iyer (roll 21CS044) qualify for X?', docs)
  assert.equal(out[0].text, 'Registrar: [different student: Sharma] has CGPA 6.1.')
  assert.equal(out[1].text, 'Official correction: [different student ID: 21CS099], has CGPA 9.2.')
  assert.equal(out[2].text, docs[2].text)
  assert.match(docs[0].text, /Meera Iyer Sharma/)
})

test('nested boolean tree evaluates OR-of-AND without CNF flattening (claude-003/004/024 pattern)', () => {
  const docs = D(
    'FINAL policy: CGPA >= 8.5, or CGPA >= 7.0 and an accepted paper.',
    'Registrar: CGPA 7.9.',
    'Notice A (official): paper accepted.',
    'Notice B (official): paper rejected.',
  )
  const plan = {
    clauses: [
      {
        policy: [1],
        any: [
          { field: 'CGPA', op: '>=', target: 8.5, observations: [obs(7.9, 2, 2, 'CGPA 7.9')] },
          {
            all: [
              { field: 'CGPA', op: '>=', target: 7.0, observations: [obs(7.9, 2, 2, 'CGPA 7.9')] },
              {
                field: 'paper',
                op: '=',
                target: 1,
                observations: [
                  obs(1, 3, 2, 'paper accepted'),
                  obs(0, 4, 2, 'paper rejected'),
                ],
              },
            ],
          },
        ],
      },
    ],
  }
  assert.deepEqual(prove(plan, docs), {
    decision: 'insufficient_info',
    evidence: ['D1', 'D2', 'D3', 'D4'],
  })
})

test('nested exception tree handles compound exception and ignores irrelevant missing branch', () => {
  const docs = D(
    'FINAL policy: CGPA >= 6.5 and attendance >= 75%. Exception: certified medical leave needs attendance >= 60%.',
    'Registrar: CGPA 7.10.',
    'Attendance office: attendance 68%.',
    'Dean of Students: medical leave is certified.',
  )
  const plan = {
    clauses: [
      { policy: [1], any: [{ field: 'CGPA', op: '>=', target: 6.5, observations: [obs(7.1, 2, 2, 'CGPA 7.10')] }] },
      {
        policy: [1],
        any: [
          { field: 'attendance', op: '>=', target: 75, observations: [obs(68, 3, 2, 'attendance 68%')] },
          {
            all: [
              { field: 'certified_leave', op: '=', target: 1, observations: [obs(1, 4, 2, 'medical leave is certified')] },
              { field: 'attendance', op: '>=', target: 60, observations: [obs(68, 3, 2, 'attendance 68%')] },
            ],
          },
        ],
      },
    ],
  }
  assert.deepEqual(prove(plan, docs), {
    decision: 'eligible',
    evidence: ['D1', 'D2', 'D3', 'D4'],
  })
})

test('provenance verifier drops unpublished values, fabricated quotes, and unofficial chats', () => {
  const docs = D(
    'FINAL policy: CodeSprint rank <= 500.',
    'CodeSprint organisers (official): final ranks are under review and have not been published.',
    'Message from Omkar Patil (21IT058): "I think I ranked around 300 in CodeSprint."',
  )
  const plan = {
    clauses: [
      {
        policy: [1],
        any: [
          {
            field: 'CodeSprint_rank',
            op: '<=',
            target: 500,
            observations: [
              obs(0, 2, 2, 'have not been published'),
              obs(300, 3, 1, 'around 300'),
              obs(150, 2, 2, 'rank 150'),
            ],
          },
        ],
      },
    ],
  }
  assert.deepEqual(prove(plan, docs), {
    decision: 'insufficient_info',
    evidence: ['D1'],
  })
})

test('multi-source bundled observations split into minimal singleton proofs (claude-002 pattern)', () => {
  const docs = D(
    'FINAL policy: paper accepted.',
    'Dean of Research (official): paper accepted.',
    'Library register (official): paper accepted.',
  )
  const plan = {
    clauses: [
      {
        policy: [1],
        any: [
          {
            field: 'paper',
            op: '=',
            target: 1,
            observations: [obs(1, [2, 3], 2, 'paper accepted')],
          },
        ],
      },
    ],
  }
  assert.deepEqual(prove(plan, docs), {
    decision: 'eligible',
    evidence: ['D1', 'D2'],
  })
})

test('general policy document cannot cite itself as a student observation when student is unnamed', () => {
  const docs = D(
    'FINAL policy: open only to 2027 batch; 2026 graduates ineligible.',
    'Registrar: Gauri Deshpande, batch 2026.',
  )
  const plan = {
    clauses: [
      {
        policy: [1],
        any: [
          {
            field: 'graduated_2026',
            op: '=',
            target: 0,
            observations: [obs(1, 1, 2, '2026 graduates ineligible')],
          },
        ],
      },
      {
        policy: [1],
        any: [
          {
            field: 'batch',
            op: '=',
            target: 2027,
            observations: [obs(2026, 2, 2, 'batch 2026')],
          },
        ],
      },
    ],
  }
  assert.deepEqual(prove(plan, docs, 'Does Gauri Deshpande qualify?'), {
    decision: 'ineligible',
    evidence: ['D1', 'D2'],
  })
})

test('time-aware datetime cutoff (YYYYMMDDHHMM) and duration conversion (18 months vs 2 years)', () => {
  const docs = D(
    'FINAL policy: submit on or before 2027-03-10 18:00 IST and 2 years experience.',
    'Portal log: submitted at 2027-03-10 18:01 IST.',
    'HR verification: 24 months full-time experience.',
  )
  const late = {
    clauses: [
      {
        policy: [1],
        any: [
          { field: 'submit_time', op: '<=', target: 202703101800, observations: [obs(202703101801, 2, 2, '2027-03-10 18:01')] },
        ],
      },
      {
        policy: [1],
        any: [
          { field: 'experience_years', op: '>=', target: 2, observations: [obs(2, 3, 2, '24 months')] },
        ],
      },
    ],
  }
  assert.deepEqual(prove(late, docs), { decision: 'ineligible', evidence: ['D1', 'D2'] })

  const docsOnTime = D(
    'FINAL policy: submit on or before 2027-03-10 18:00 IST and 2 years experience.',
    'Portal log: submitted at 2027-03-10 17:59 IST.',
    'HR verification: 24 months full-time experience.',
  )
  const onTime = {
    clauses: [
      {
        policy: [1],
        any: [
          { field: 'submit_time', op: '<=', target: 202703101800, observations: [obs(202703101759, 2, 2, '2027-03-10 17:59')] },
        ],
      },
      {
        policy: [1],
        any: [
          { field: 'experience_years', op: '>=', target: 2, observations: [obs(2, 3, 2, '24 months')] },
        ],
      },
    ],
  }
  assert.deepEqual(prove(onTime, docsOnTime), { decision: 'eligible', evidence: ['D1', 'D2', 'D3'] })
})

test('field-agnostic unchanged filtering works on unseen fields like internship_weeks', () => {
  const docs = D(
    'FINAL policy: at least 16 internship weeks.',
    'Transcript: 12 internship weeks.',
    'Official correction: CGPA 8.0. Internship weeks unchanged.',
  )
  const plan = {
    clauses: [
      {
        policy: [1],
        any: [
          {
            field: 'internship_weeks',
            op: '>=',
            target: 16,
            observations: [
              obs(12, 2, 2, '12 internship weeks'),
              obs(12, 3, 3, 'Internship weeks unchanged'),
            ],
          },
        ],
      },
    ],
  }
  assert.deepEqual(prove(plan, docs), { decision: 'ineligible', evidence: ['D1', 'D2'] })
})

test('hybrid malformed JSON falls back once to direct mode when valid', async () => {
  process.env.GEMINI_API_KEY = 'test-only'
  const input = {
    case_id: 'fallback-1',
    question: 'Does Asha qualify?',
    documents: D('Final: CGPA >= 7', 'Asha CGPA 8'),
  }
  const stats = {}
  let n = 0
  const send = async () => {
    n++
    const text = n === 1 ? '{"clauses":[{"policy":' : '{"decision":"eligible","evidence":["D1","D2"]}'
    return Response.json({ candidates: [{ content: { parts: [{ text }] } }] })
  }
  const out = await analyse(input, { send, stats })
  assert.deepEqual(out, { decision: 'eligible', evidence: ['D1', 'D2'] })
  assert.equal(stats.calls, 2)
})

test('all 16 unseen packets have 30 unique records and valid reference sets', () => {
  assert.equal(unseen.length, 16)
  for (const f of unseen) {
    assert.equal(normalize(f.input).documents.length, 30)
    for (const s of f.sets) assert(valid({ decision: f.decision, evidence: s }, f.input.documents))
  }
})
