import test from 'node:test'
import assert from 'node:assert/strict'
import { analyse } from '../lib/gemini.js'
import { prove } from '../lib/proof.js'

process.env.GEMINI_API_KEY = 'mock-only-not-a-key'

const D = (...t) => t.map((text, i) => ({ id: 'D' + (i + 1), text }))
const obs = (value, source, rank = 2, quote) => ({
  sources: Array.isArray(source) ? source : [source],
  rank,
  value,
  ...(quote !== undefined ? { quote } : {}),
})

function withFakeClock(fn) {
  const realDateNow = Date.now
  const realSetTimeout = globalThis.setTimeout
  const realClearTimeout = globalThis.clearTimeout
  const realAbortTimeout = AbortSignal.timeout
  let now = 1_700_000_000_000
  let nextId = 1
  const timers = new Map()
  const schedule = (ms, cb) => {
    const id = nextId++
    timers.set(id, { at: now + Math.max(0, ms), cb })
    return id
  }
  const advance = async (ms) => {
    const end = now + ms
    while (true) {
      let earliest = null
      for (const [id, t] of timers) {
        if (t.at <= end && (!earliest || t.at < earliest.t.at)) earliest = { id, t }
      }
      if (!earliest) break
      timers.delete(earliest.id)
      now = Math.max(now, earliest.t.at)
      earliest.t.cb()
      for (let i = 0; i < 8; i++) await Promise.resolve()
    }
    now = end
    for (let i = 0; i < 8; i++) await Promise.resolve()
  }
  Date.now = () => now
  globalThis.setTimeout = (cb, ms = 0, ...args) => schedule(ms, () => cb(...args))
  globalThis.clearTimeout = (id) => timers.delete(id)
  AbortSignal.timeout = (ms) => {
    const ac = new AbortController()
    schedule(ms, () => ac.abort(new DOMException(`timeout ${ms}`, 'TimeoutError')))
    ac.signal._timeoutMs = ms
    return ac.signal
  }
  return fn({
    elapsed: () => now - 1_700_000_000_000,
    advance,
    shift: (d) => { now += d },
  }).finally(() => {
    Date.now = realDateNow
    globalThis.setTimeout = realSetTimeout
    globalThis.clearTimeout = realClearTimeout
    AbortSignal.timeout = realAbortTimeout
  })
}

const waitAbort = (signal) =>
  new Promise((_, reject) => {
    if (signal.aborted) return reject(signal.reason)
    signal.addEventListener('abort', () => reject(signal.reason), { once: true })
  })

const sampleInput = {
  case_id: 'deadline-check',
  question: 'Does Asha qualify for Nexa?',
  documents: D('Nexa final policy requires CGPA >= 7.0.', 'Asha has CGPA 7.2.'),
}

const validPlan = () =>
  Response.json({
    candidates: [
      {
        content: {
          parts: [
            {
              text: JSON.stringify({
                clauses: [
                  {
                    policy: [1],
                    any: [
                      {
                        field: 'cgpa',
                        op: '>=',
                        target: 7.0,
                        observations: [obs(7.2, 2, 2, 'CGPA 7.2')],
                      },
                    ],
                  },
                ],
              }),
            },
          ],
        },
      },
    ],
  })

test('shared deadline cuts off 20s first attempt + slow retry at 26s total', () =>
  withFakeClock(async ({ elapsed, advance }) => {
    const stats = {}
    const caps = []
    let doneAt = null
    const p = analyse(sampleInput, {
      stats,
      send: async (_, init) => {
        caps.push(init.signal._timeoutMs)
        if (caps.length === 1) return waitAbort(init.signal)
        return Promise.race([
          waitAbort(init.signal),
          new Promise((r) => setTimeout(() => r(validPlan()), 12000)),
        ])
      },
    }).then(
      () => { doneAt = elapsed(); return { ok: true } },
      (err) => { doneAt = elapsed(); return { err } },
    )
    await advance(35000)
    const res = await p
    assert.equal(res.err?.status, 504)
    assert.equal(stats.calls, 2)
    assert.deepEqual(caps, [20000, 6000])
    assert.equal(doneAt, 26000)
  }))

test('5xx with < 4400 ms remaining skips the 400 ms backoff and throws 504 immediately', () =>
  withFakeClock(async ({ elapsed, shift }) => {
    const stats = {}
    const deadline = Date.now() + 26000
    await assert.rejects(
      analyse(sampleInput, {
        stats,
        deadline,
        send: async () => {
          shift(21800) // 4200 ms left -> after 400 ms backoff only 3800 ms remain
          return new Response('', { status: 503 })
        },
      }),
      { status: 504 },
    )
    assert.equal(stats.calls, 1)
    assert.equal(elapsed(), 21800)
  }))

test('expired caller deadline skips attempt 0 cleanly without calling fetch', () =>
  withFakeClock(async () => {
    const stats = {}
    let called = false
    await assert.rejects(
      analyse(sampleInput, {
        stats,
        deadline: Date.now() - 10,
        send: async () => {
          called = true
          return validPlan()
        },
      }),
      { status: 504 },
    )
    assert.equal(called, false)
    assert.equal(stats.calls || 0, 0)
  }))

test('sub-second remaining budget caps attempt 0 strictly to left (no 1000ms overshoot)', () =>
  withFakeClock(async ({ advance }) => {
    const caps = []
    const p = analyse(sampleInput, {
      deadline: Date.now() + 500,
      send: async (_, init) => {
        caps.push(init.signal._timeoutMs)
        return waitAbort(init.signal)
      },
    }).catch((err) => err)
    await advance(1000)
    const err = await p
    assert.equal(err.status, 504)
    assert.deepEqual(caps, [500])
  }))

test('recoverSiblingConflicts catches omitted same-office contradicting rank (live-hard-3 pattern)', () => {
  const docs = D(
    'FINAL policy: qualifies if (CGPA >= 9.0) OR (CGPA >= 7.0 AND GATE CS rank <= 400).',
    'Registrar (official): Ritu Sharma (23IT029), CGPA 7.85.',
    'GATE organising committee (official notice G-10, 2027-02-20): Ritu Sharma (23IT029) secured GATE CS rank 320.',
    'GATE organising committee (official notice G-11, 2027-02-20): Ritu Sharma (23IT029) secured GATE CS rank 485.',
    'Student group chat (unofficial): Ritu got rank 320.',
    'GATE organising committee (official notice G-12, 2027-02-20): Ritu Sharma (23IT099) secured GATE CS rank 910.',
  )
  const plan = {
    clauses: [
      {
        policy: [1],
        any: [
          { field: 'CGPA', op: '>=', target: 9.0, observations: [obs(7.85, 2, 2, 'CGPA 7.85')] },
          {
            all: [
              { field: 'CGPA', op: '>=', target: 7.0, observations: [obs(7.85, 2, 2, 'CGPA 7.85')] },
              {
                field: 'GATE_CS_rank',
                op: '<=',
                target: 400,
                observations: [obs(320, 3, 2, 'GATE CS rank 320')],
              },
            ],
          },
        ],
      },
    ],
  }
  assert.deepEqual(
    prove(plan, docs, 'Does Ritu Sharma (roll 23IT029) qualify for Nimbus Bio?'),
    { decision: 'insufficient_info', evidence: ['D1', 'D2', 'D3', 'D4'] },
  )
})

test('recoverSiblingConflicts ignores duplicates, different offices, different rolls, and rank-3 overrides', () => {
  const docs = D(
    'FINAL policy: GATE rank <= 400.',
    'GATE organising committee (official notice G-10): Ritu Sharma (23IT029) secured GATE rank 320.',
    'GATE organising committee (official notice G-11): Ritu Sharma (23IT029) secured GATE rank 320.',
    'GATE organising committee (official notice G-12): Ritu Sharma (23IT099) secured GATE rank 910.',
    'HackFest organising committee (official): Ritu Sharma (23IT029) secured GATE rank 910.',
    'GATE organising committee (official): Ritu Sharma (23IT029) secured GATE rank 800.',
  )
  const basePlan = {
    clauses: [
      {
        policy: [1],
        any: [
          {
            field: 'GATE_rank_2027',
            op: '<=',
            target: 400,
            observations: [obs(320, 2, 2, 'GATE rank 320')],
          },
        ],
      },
    ],
  }
  // Doc 6 IS same office + same roll + different rank (800), so it triggers conflict.
  assert.equal(
    prove(basePlan, docs, 'Does Ritu Sharma (roll 23IT029) qualify?').decision,
    'insufficient_info',
  )
  // Without doc 6, duplicates/different-roll/different-office must NOT false-trigger.
  assert.deepEqual(
    prove(basePlan, docs.slice(0, 5), 'Does Ritu Sharma (roll 23IT029) qualify?'),
    { decision: 'eligible', evidence: ['D1', 'D2'] },
  )
  // With a rank-3 official correction winning, rank-2 siblings must NOT resurrect a conflict.
  const docsWithCorr = [
    ...docs.slice(0, 6),
    { id: 'D7', text: 'GATE organising committee - OFFICIAL CORRECTION: Ritu Sharma (23IT029) GATE rank is 310.' },
  ]
  const corrPlan = {
    clauses: [
      {
        policy: [1],
        any: [
          {
            field: 'GATE_rank_2027',
            op: '<=',
            target: 400,
            observations: [obs(310, 7, 3, 'GATE rank is 310')],
          },
        ],
      },
    ],
  }
  assert.deepEqual(
    prove(corrPlan, docsWithCorr, 'Does Ritu Sharma (roll 23IT029) qualify?'),
    { decision: 'eligible', evidence: ['D1', 'D7'] },
  )
})

test('singlePolicyAlternatives cites only one competing final notice for agreed disqualifier (extreme-3 & unseen-413)', () => {
  // Pattern 1: extreme-3 compound clause with strict datetime cutoff
  const docs3 = D(
    'Placement Cell - FINAL notice A, Helion Core 2027 Embedded Drive: requires CGPA >= 7.5, portfolio submitted strictly before 2027-05-12 14:00 IST, and national hackathon rank <= 250.',
    'Placement Cell - FINAL notice B, Helion Core 2027 Embedded Drive: requires CGPA >= 8.2, portfolio submitted strictly before 2027-05-12 14:00 IST, and national hackathon rank <= 250. Both final notices have equal standing.',
    'Registrar (official): Vivek Kulkarni (24ME073) CGPA 8.60.',
    'Academic office (official): Vivek Kulkarni (24ME073) CGPA 7.90.',
    'Placement portal log (official): Vivek Kulkarni (24ME073) submitted portfolio at 2027-05-12 14:00 IST.',
  )
  const plan3 = {
    clauses: [
      {
        policy: [1, 2],
        any: [
          {
            all: [
              { field: 'CGPA', op: '>=', target: 7.5, observations: [obs(8.6, 3, 2, 'CGPA 8.60'), obs(7.9, 4, 2, 'CGPA 7.90')] },
              { field: 'portfolio_time', op: '<', target: 202705121400, observations: [obs(202705121400, 5, 2, '2027-05-12 14:00')] },
            ],
          },
          {
            all: [
              { field: 'CGPA', op: '>=', target: 8.2, observations: [obs(8.6, 3, 2, 'CGPA 8.60'), obs(7.9, 4, 2, 'CGPA 7.90')] },
              { field: 'portfolio_time', op: '<', target: 202705121400, observations: [obs(202705121400, 5, 2, '2027-05-12 14:00')] },
            ],
          },
        ],
      },
    ],
  }
  assert.deepEqual(
    prove(plan3, docs3, 'Does Vivek Kulkarni (roll 24ME073) qualify?'),
    { decision: 'ineligible', evidence: ['D1', 'D5'] },
  )

  // Pattern 2: unseen-413 compound clause with agreed zero active backlogs
  const docs413 = D(
    'Placement Cell - FINAL notice A, Trident 2027 Heavy Drive: requires minimum CGPA 7.5 and zero active backlogs.',
    'Placement Cell - FINAL notice B, Trident 2027 Heavy Drive: requires minimum CGPA 8.0 and zero active backlogs. Both final notices have equal standing.',
    'Registrar (official): Devika Bose (22XX053) CGPA 7.80.',
    'Office of Examinations (official): Devika Bose (22XX053) has 1 active backlog.',
  )
  const plan413 = {
    clauses: [
      {
        policy: [1, 2],
        any: [
          {
            all: [
              { field: 'CGPA', op: '>=', target: 8.0, observations: [obs(7.8, 3, 2, 'CGPA 7.80')] },
              { field: 'active_backlogs', op: '=', target: 0, observations: [obs(1, 4, 2, '1 active backlog')] },
            ],
          },
          {
            all: [
              { field: 'CGPA', op: '>=', target: 7.5, observations: [obs(7.8, 3, 2, 'CGPA 7.80')] },
              { field: 'active_backlogs', op: '=', target: 0, observations: [obs(1, 4, 2, '1 active backlog')] },
            ],
          },
        ],
      },
    ],
  }
  assert.deepEqual(
    prove(plan413, docs413, 'Does Devika Bose (roll 22XX053) qualify?'),
    { decision: 'ineligible', evidence: ['D1', 'D4'] },
  )

  // Negative guard: disagreeing backlog rules (zero vs at most 1) MUST keep both notices
  const docsDiffBl = D(
    'Placement Cell - FINAL notice A: requires CGPA >= 7.5 and zero active backlogs.',
    'Placement Cell - FINAL notice B: requires CGPA >= 8.0 and at most 1 active backlog.',
    'Office of Examinations (official): Devika Bose (22XX053) has 1 active backlog.',
  )
  const planDiffBl = {
    clauses: [
      {
        policy: [1, 2],
        any: [{ field: 'active_backlogs', op: '=', target: 0, observations: [obs(1, 3, 2, '1 active backlog')] }],
      },
    ],
  }
  assert.deepEqual(
    prove(planDiffBl, docsDiffBl, 'Does Devika Bose (roll 22XX053) qualify?'),
    { decision: 'ineligible', evidence: ['D1', 'D2', 'D3'] },
  )

  // Negative guard: disagreeing date operators (before vs on or before) MUST keep both notices
  const docsDiffOp = D(
    'Placement Cell - FINAL notice A: portfolio submitted before 2027-05-12 14:00 IST.',
    'Placement Cell - FINAL notice B: portfolio submitted on or before 2027-05-12 14:00 IST.',
    'Placement portal log (official): Vivek Kulkarni (24ME073) submitted portfolio at 2027-05-12 14:00 IST.',
  )
  const planDiffOp = {
    clauses: [
      {
        policy: [1, 2],
        any: [{ field: 'portfolio_time', op: '<', target: 202705121400, observations: [obs(202705121400, 3, 2, '2027-05-12 14:00')] }],
      },
    ],
  }
  assert.deepEqual(
    prove(planDiffOp, docsDiffOp, 'Does Vivek Kulkarni (roll 24ME073) qualify?'),
    { decision: 'ineligible', evidence: ['D1', 'D2', 'D3'] },
  )
})
