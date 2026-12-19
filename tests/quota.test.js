import test from 'node:test'
import assert from 'node:assert/strict'
import { analyse, defaultModel } from '../lib/gemini.js'
import { makeCooldown } from '../lib/quota.js'
import { dev } from './cases.js'

process.env.GEMINI_API_KEY = 'test-only'
const { input } = dev[0]
const modelLimit = { quotaDimensions: { model: defaultModel } }
const shared = { quotaId: 'RequestsPerProject' }
const quota = (...violations) =>
  Response.json(
    { error: { details: [{ violations }, { retryDelay: '12.6s' }] } },
    { status: 429 },
  )
const valid = () =>
  Response.json({
    candidates: [
      {
        content: {
          parts: [
            {
              text: JSON.stringify({
                decision: dev[0].decision,
                evidence: dev[0].sets[0],
              }),
            },
          ],
        },
      },
    ],
  })

test('model-specific limit switches once and subsequent requests skip cooling model', async () => {
  const cooldown = makeCooldown()
  const urls = []
  const opts = {
    model: defaultModel,
    mode: 'direct',
    cooldown,
    send: async (url) => {
      urls.push(url)
      return urls.length === 1 ? quota(modelLimit) : valid()
    },
  }
  for (let n = 0; n < 2; n++)
    assert.equal((await analyse(input, opts)).decision, dev[0].decision)
  assert.equal(urls.length, 3)
  assert.match(urls[0], /3\.1-flash-lite/)
  assert.match(urls[1], /3\.5-flash-lite/)
  assert.equal(urls[2], urls[1])
})
test('mixed and shared quota stop all calls until retry delay', async () => {
  const cooldown = makeCooldown(),
    stats = {}
  const opts = { cooldown, stats, send: async () => quota(modelLimit, shared) }
  await assert.rejects(analyse(input, opts), { status: 429, retryAfter: 13 })
  await assert.rejects(analyse(input, opts), { status: 429 })
  assert.equal(stats.calls, 1)
})
test('both model quotas exhausted return 429 within two attempts', async () => {
  const stats = {}
  await assert.rejects(
    analyse(input, {
      model: defaultModel,
      stats,
      send: async () => quota(modelLimit),
    }),
    { status: 429 },
  )
  assert.equal(stats.calls, 2)
})
test('opaque provider response propagates retry-after without switching', async () => {
  const stats = {}
  await assert.rejects(
    analyse(input, {
      stats,
      send: async () =>
        new Response('', { status: 429, headers: { 'Retry-After': '25' } }),
    }),
    { status: 429, retryAfter: 25 },
  )
  assert.equal(stats.calls, 1)
})
