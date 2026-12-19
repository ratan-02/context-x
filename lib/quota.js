import { Failure } from './proof.js'

// Classify only structured provider fields. Never log provider messages,
// request headers, packets or account identifiers.
export async function quotaInfo(response) {
  const data = await response.json().catch(() => null)
  const details = data?.error?.details
  const entries = Array.isArray(details) ? details : []
  const limits = entries.flatMap((d) =>
    Array.isArray(d?.violations) ? d.violations : [],
  )
  const modelOnly =
    limits.length > 0 &&
    limits.every(
      (v) => v?.quotaDimensions?.model || /PerModel/i.test(v?.quotaId || ''),
    )
  const scope = !limits.length ? 'unknown' : modelOnly ? 'model' : 'shared'
  const delay = entries.find(
    (d) => typeof d?.retryDelay === 'string',
  )?.retryDelay
  const seconds = Math.ceil(
    Number(response.headers.get('retry-after')) || parseFloat(delay),
  )
  const retryAfter = Number.isSafeInteger(seconds) && seconds > 0 ? seconds : 60
  return { scope, retryAfter }
}

export function limited(seconds) {
  const error = new Failure(429, 'Gemini rate limit reached. Retry later.')
  error.retryAfter = seconds
  return error
}

// Best effort within a warm instance. Share timestamps only, never case data.
export function makeCooldown() {
  const until = new Map()
  return {
    block(model, seconds) {
      until.set(
        model,
        Math.max(until.get(model) || 0, Date.now() + seconds * 1000),
      )
    },
    remaining(model) {
      return Math.max(
        0,
        Math.ceil(((until.get(model) || 0) - Date.now()) / 1000),
      )
    },
  }
}
