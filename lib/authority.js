// Verify narrow, explicit provenance cues in already scoped sources.
// No text outside the extracted field's sources can change its value.
const decimal = /(?<![\d.])\d+(?:\.\d+)?(?!\d)/g
const contains = (text, value) =>
  (text.match(decimal) || []).map(Number).includes(value)
const fields = [
  /backlogs?/i,
  /(?:cgpa|gpa)/i,
  /attendance/i,
  /degree/i,
  /branch/i,
  /experience/i,
  /score/i,
  /credits?/i,
  /graduation/i,
]
function fieldType(field) {
  return fields.find((pattern) => pattern.test(field || ''))
}
const supersession =
  /\b(?:supersed(?:es|ing)|replaces?|replacing|overrides?|overriding)\s+(?:the\s+)?(\d+(?:\.\d+)?)\b/i
export function resolveFacts(atom, facts, docs) {
  const type = fieldType(atom.field)
  const text = (f) => docs[f.sources[0] - 1].text || ''
  const corrections = facts.filter(
    (f) => f.rank === 3 && f.sources.length === 1,
  )
  return facts.filter((f) => {
    if (f.sources.length !== 1) return true
    // A field mentioned only as unchanged does not assert its value.
    if (type) {
      const mentions = text(f)
        .split(/[;,\n]|[.!?]\s+/)
        .filter((s) => type.test(s))
      if (
        mentions.length &&
        mentions.every(
          (s) =>
            /\b(?:unchanged|no change to|not amended|as before)\b/i.test(s) &&
            !/\d|\b(?:zero|none|no active)\b/i.test(s),
        )
      )
        return false
    }
    if (f.rank !== 3) return true
    return !corrections.some((newer) => {
      if (newer.value === f.value) return false
      const old = text(newer).match(supersession)
      return (
        old &&
        Number(old[1]) === f.value &&
        contains(text(newer).slice(old.index + old[0].length), newer.value)
      )
    })
  })
}

function direction(op) {
  return op[0]
}
// Reconcile competing versions only for the same single numeric test.
// Independent tests (including upper and lower bounds) remain in force.
export function resolveRules(clauses, docs) {
  return clauses.map((c) => {
    if (c.any.length !== 1) return c
    const a = c.any[0],
      type = fieldType(a.field)
    if (!type || !['>', '<'].includes(direction(a.op))) return c
    const text = (i) => docs[i - 1].text || ''
    const corrections = c.policy.filter((i) => {
      const s = text(i)
      return (
        /\bofficial (?:policy )?(?:correction|amendment)\b/i.test(s) &&
        /\b(?:policy|drive|recruitment)\b/i.test(s) &&
        type.test(s) &&
        /(?:minimum|maximum|at least|at most|requires?|threshold|cutoff|[<>])/i.test(
          s,
        ) &&
        contains(s, a.target)
      )
    })
    if (
      corrections.length === 1 &&
      c.policy.every((i) => type.test(text(i))) &&
      !/\b(?:unless|except|waiv\w*|see|refer|section|clause)\b/i.test(
        text(corrections[0]),
      )
    ) {
      return { ...c, policy: corrections }
    }
    const finals = (rule) =>
      rule.policy.filter((i) => {
        const s = text(i)
        return (
          /\bfinal\b/i.test(s) &&
          !/\b(?:draft|supersed\w*|replac\w*|correction|amendment)\b/i.test(
            s,
          ) &&
          type.test(s) &&
          contains(s, rule.any[0].target)
        )
      })
    const current = finals(c)
    if (!current.length) return c
    const peer = clauses.find((other) => {
      const b = other.any[0]
      return (
        other.any.length === 1 &&
        a.field.toLowerCase() === b.field?.toLowerCase() &&
        direction(b.op) === direction(a.op) &&
        b.target !== a.target &&
        finals(other).some((i) => !current.includes(i))
      )
    })
    if (!peer) return c
    const different = finals(peer).find((i) => !current.includes(i))
    return {
      policy: [current[0], different],
      any: [{ ...a, observations: [] }],
    }
  })
}
