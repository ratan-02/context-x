import { normalize, Failure } from '../lib/proof.js'
import { analyse } from '../lib/gemini.js'
import { makeCooldown } from '../lib/quota.js'
const cooldown = makeCooldown()
const limit = 96000
let active = 0
export default async function handler(req, res) {
  const deadline = Date.now() + 26000
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  const reply = (code, body) => {
    res.statusCode = code
    res.end(JSON.stringify(body))
  }
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST')
      throw new Failure(405, 'POST only.')
    }
    if (!/^application\/json\b/i.test(req.headers['content-type'] || ''))
      throw new Failure(415, 'Expected application/json.')
    const large = new Failure(413, 'Packet exceeds 96 KB.')
    if (+req.headers['content-length'] > limit) throw large
    let body = req.body
    if (body === undefined) {
      const chunks = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > limit) throw large
        chunks.push(chunk)
      }
      body = Buffer.concat(chunks).toString()
    }
    if (typeof body === 'string') {
      if (Buffer.byteLength(body) > limit) throw large
      body = JSON.parse(body)
    }
    if (Buffer.byteLength(JSON.stringify(body)) > limit) throw large
    const packet = normalize(body)
    if (active >= 12) throw new Failure(429, 'Server busy. Retry later.')
    active++
    try {
      const stats = {}
      try {
        reply(200, await analyse(packet, { stats, cooldown, deadline }))
      } finally {
        if (stats.quotaScope)
          console.warn('Gemini quota scope', stats.quotaScope)
      }
    } finally {
      active--
    }
  } catch (err) {
    if (err.retryAfter) res.setHeader('Retry-After', String(err.retryAfter))
    if (err instanceof Failure) return reply(err.status, { error: err.message })
    if (err instanceof SyntaxError || err.statusCode === 400)
      return reply(400, { error: 'Malformed JSON.' })
    reply(500, { error: 'Request failed.' })
  }
}
