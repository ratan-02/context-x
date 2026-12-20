import { extractStudent, markNames } from './identity.js'
// Verify narrow, explicit provenance cues in already scoped sources.
// No text outside the extracted field's sources can change its value.
const decimal = /(?<![\d.])(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?!\d)/g
const wordNumbers = {
  zero: 0,
  nil: 0,
  one: 1,
  once: 1,
  single: 1,
  two: 2,
  twice: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
  hundred: 100,
}

const knownFields = [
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
const genericFieldWords = new Set([
  'the',
  'and',
  'for',
  'has',
  'min',
  'max',
  'minimum',
  'maximum',
  'status',
  'count',
  'valid',
  'approved',
  'required',
  'student',
])
function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
export function fieldPattern(field) {
  const known = knownFields.find((pattern) => pattern.test(field || ''))
  if (known) return known
  const tokens = String(field || '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !genericFieldWords.has(w))
  if (!tokens.length) return null
  return new RegExp('\\b(?:' + tokens.map(escapeRegex).join('|') + ')s?\\b', 'i')
}

function parseTime(raw, ampm) {
  if (!raw) return null
  const [hRaw, mRaw] = raw.split(':')
  let h = Number(hRaw)
  const m = Number(mRaw)
  if (ampm) {
    const tag = ampm.toLowerCase()
    if (tag === 'pm' && h < 12) h += 12
    if (tag === 'am' && h === 12) h = 0
  }
  if (h < 0 || h > 23 || m < 0 || m > 59) return null
  return String(h).padStart(2, '0') + String(m).padStart(2, '0')
}

function extractDates(text) {
  const dates = new Set()
  const re =
    /\b(\d{4}-\d{2}-\d{2}|\d{1,2} [a-z]{3,9} \d{4}|[a-z]{3,9} \d{1,2},? \d{4})(?:[\s,]+(?:at\s+)?(\d{1,2}:\d{2})(?:\s*(am|pm))?)?\b/gi
  for (const [, rawDate, rawTime, ampm] of text.matchAll(re)) {
    const d = new Date(rawDate + ' UTC')
    if (!Number.isFinite(d.valueOf())) continue
    const ymd = d.toISOString().slice(0, 10).replaceAll('-', '')
    dates.add(Number(ymd))
    const hhmm = parseTime(rawTime, ampm)
    if (hhmm) dates.add(Number(ymd + hhmm))
  }
  return dates
}

function extractNumbers(text) {
  const nums = (text.match(decimal) || []).map((m) =>
    Number(m.replaceAll(',', '')),
  )
  for (const [, w] of text.matchAll(/\b([a-z]+)\b/gi)) {
    const v = wordNumbers[w.toLowerCase()]
    if (v !== undefined) nums.push(v)
  }
  for (const d of extractDates(text)) nums.push(d)
  return nums
}

const near = (a, b) => Math.abs(a - b) <= 1e-6
const contains = (text, value) => extractNumbers(text).some((n) => near(n, value))

const unpublishedCue =
  /\b(?:not (?:yet )?(?:been )?(?:published|released|declared|announced|finalized|issued|verified|available|posted)|unpublished|under (?:verification|review)|pending|awaiting|to be announced|tba|tbd)\b/i

export function isUnpublished(text, field) {
  if (/publish|release|pending|review|announce|availab/i.test(field || ''))
    return false
  return unpublishedCue.test(text || '')
}

export function isUnofficial(text, includeDraft = true) {
  const s = text || ''
  if (
    /^\s*(?:rumou?r|gossip|(?:student |peer )?(?:group )?chat|personal blog|blog post|student poll|hearsay|unverified|unofficial)\b/i.test(
      s,
    )
  )
    return true
  if (
    /\b(?:unofficial|rumou?r|gossip|student group chat|peer chat|personal blog|blog post|batch group|according to a friend|fingers crossed)\b/i.test(
      s,
    )
  )
    return true
  if (
    /^\s*(?:forwarded )?message\b/i.test(s) &&
    (/\b(?:i think|around \d+|probably|guess|unofficial|batch group)\b/i.test(
      s,
    ) ||
      !/\b(?:dean|registrar|office|cell|committee|exam|chair|director|advisor|supervisor|organis|organizer|coordinator|official)\b/i.test(
        s,
      ))
  )
    return true
  if (!includeDraft) return false
  if (
    /\b(?:unapproved|not approved)\b/i.test(s) &&
    !/\bfinal\b/i.test(s)
  )
    return true
  if (
    /\bdraft\b/i.test(s) &&
    !/\bfinal\b/i.test(s) &&
    !/\b(?:supersed|replac)\w*\b/i.test(s)
  )
    return true
  return false
}

export function quoteMatches(quote, text) {
  const q = String(quote || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
  const t = String(text || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
  if (!q || !t) return false
  if (t.includes(q)) return true
  const qTokens = q
    .split(/[^a-z0-9.]+/)
    .filter((w) => w.length >= 3 || /^\d+(?:\.\d+)?$/.test(w))
  if (!qTokens.length) return false
  const tTokens = new Set(t.split(/[^a-z0-9.]+/))
  const hits = qTokens.filter((w) => tTokens.has(w) || t.includes(w)).length
  return hits >= Math.ceil(qTokens.length * 0.7)
}

export function containsValue(text, value, atom) {
  const s = text || ''
  const isCategoricalBool =
    (atom?.op === '=' || atom?.op === '!=') &&
    (atom?.target === 0 || atom?.target === 1) &&
    (value === 0 || value === 1)
  if (isCategoricalBool) return true

  const nums = extractNumbers(s)
  if (nums.some((n) => near(n, value))) return true

  // Allow value 0 as an explicit mismatch on exact non-boolean equality (e.g. batch=2027 when record says 2026).
  if (
    atom?.op === '=' &&
    atom?.target > 1 &&
    value === 0 &&
    !contains(s, atom.target) &&
    /\d/.test(s)
  )
    return true

  // Handle explicit zero/one count phrasing (e.g. "no active backlogs", "backlog-free").
  if (
    value === 0 &&
    (atom?.target === 0 || /backlog/i.test(atom?.field || '')) &&
    !unpublishedCue.test(s) &&
    /\b(?:zero|nil|backlog-?free|no\s+(?:active\s+)?backlogs?|without\s+(?:any\s+)?backlogs?|none)\b/i.test(
      s,
    )
  )
    return true
  if (
    value === 1 &&
    atom?.target === 0 &&
    (/\b(?:multiple|several|many)\s+(?:active\s+)?backlogs?\b/i.test(s) ||
      (/\b(?:active\s+)?backlog\b/i.test(s) &&
        !/\b(?:no|zero|without|not)\b/i.test(s)))
  )
    return true

  // Duration unit conversions (months <-> years, days <-> weeks).
  if (
    /\b(?:year|month|week|day|experience|duration|internship)\b/i.test(
      (atom?.field || '') + ' ' + s,
    )
  ) {
    const scaled = [
      value * 12,
      value / 12,
      value * 7,
      value / 7,
      value * 30,
      value / 30,
    ]
    if (nums.some((n) => scaled.some((cand) => near(n, cand)))) return true
  }

  // Relative arithmetic updates ("7.1 + 0.4 bonus").
  if (
    /\b(?:increase|bonus|plus|add(?:ed)?|deduct|minus|subtract|reduce)\b/i.test(
      s,
    )
  ) {
    for (let i = 0; i < nums.length; i++) {
      for (let j = i + 1; j < nums.length; j++) {
        if (
          near(nums[i] + nums[j], value) ||
          near(Math.abs(nums[i] - nums[j]), value)
        )
          return true
      }
    }
  }
  return false
}

const correctionCue =
  /\b(?:correction|corrected|correcting|amend(?:ed|ment)?|revis(?:ed|es|ion)|supersed(?:es|ed|ing)|replac(?:es|ed|ing)|erratum|addendum|rectif(?:ied|ies|ication)|updat(?:ed|es|ing))\b/i
const officialCue =
  /\b(?:official|registrar|dean|office|transcript|committee|board|exam|examinations|cell|council|department|faculty|supervisor|director|organizer|organiser|notice|certificate|register|record|portal|log|letter|acm)\b/i

const supersession =
  /\b(?:supersed(?:es|ing)|replaces?|replacing|overrides?|overriding)\s+(?:the\s+)?(\d+(?:\.\d+)?)\b/i

function mentionsStudent(text, student) {
  if (!student) return true
  const lower = String(text || '').toLowerCase()
  if (student.roll && lower.includes(student.roll.toLowerCase())) return true
  const parts = student.name
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length >= 2)
  return parts.length > 0 && parts.every((w) => lower.includes(w))
}

function normalizeObservations(atom, facts, docs, policy, student) {
  const policySet = Array.isArray(policy) ? new Set(policy) : null
  const out = []
  for (const f of facts) {
    const hasTexts = f.sources.every((id) => typeof docs[id - 1]?.text === 'string')
    if (!hasTexts) {
      out.push(f)
      continue
    }
    const checkDraft = f.quote !== undefined
    const validSources = f.sources.filter((id) => {
      const s = docs[id - 1].text
      if (isUnofficial(s, checkDraft)) return false
      if (policySet?.has(id) && student && !mentionsStudent(s, student))
        return false
      return true
    })
    if (!validSources.length) continue

    // Check bundled multi-source observations for independent redundant proofs.
    if (validSources.length > 1) {
      const isCat =
        atom?.op === '=' &&
        (atom?.target === 1 || atom?.target === 0) &&
        (f.value === 0 || f.value === 1)
      if (!isCat) {
        const independent = validSources.filter((id) => {
          const s = docs[id - 1].text
          return (
            !isUnpublished(s, atom?.field) &&
            !/\bunchanged\b/i.test(s) &&
            containsValue(s, f.value, atom)
          )
        })
        if (independent.length >= 1) {
          for (const id of independent) out.push({ ...f, sources: [id] })
          continue
        }
      } else {
        const quoteWords = String(f.quote || atom?.field || '')
          .toLowerCase()
          .split(/[^a-z0-9]+/)
          .filter((w) => w.length >= 4)
        const independent = validSources.filter((id) => {
          const s = docs[id - 1].text
          if (isUnpublished(s, atom?.field)) return false
          if (
            /\b(?:unchanged|counts as|qualifies as|equivalent to|see |refer to)\b/i.test(
              s,
            )
          )
            return false
          const sl = s.toLowerCase()
          return !quoteWords.length || quoteWords.some((w) => sl.includes(w))
        })
        if (independent.length >= 2) {
          for (const id of independent) out.push({ ...f, sources: [id] })
          continue
        }
      }
    }

    // Single-source (or genuine joint multi-source) provenance checks.
    if (validSources.length === 1) {
      const s = docs[validSources[0] - 1].text
      if (f.quote !== undefined && !quoteMatches(f.quote, s)) continue
      const fieldRe = fieldPattern(atom?.field)
      const relParts = fieldRe
        ? s.split(/[;,\n]|[.!?]\s+/).filter((part) => fieldRe.test(part))
        : []
      const relText = relParts.length ? relParts.join(' ') : s
      const isCat =
        atom?.op === '=' &&
        atom?.target === 1 &&
        (f.value === 0 || f.value === 1)
      if (
        (f.quote && isUnpublished(f.quote, atom?.field)) ||
        (isUnpublished(relText, atom?.field) &&
          (isCat || !containsValue(relText, f.value, atom)))
      ) {
        continue
      }
      if (f.quote !== undefined && !containsValue(s, f.value, atom)) continue
      let rank = f.rank
      if (rank === 3 && !correctionCue.test(s)) {
        rank = officialCue.test(s) ? 2 : 1
      }
      out.push({ ...f, sources: validSources, rank })
    } else {
      const joinedText = validSources.map((id) => docs[id - 1].text).join(' ')
      if (f.quote !== undefined) {
        if (!quoteMatches(f.quote, joinedText)) continue
        if (isUnpublished(f.quote, atom?.field)) continue
        if (!containsValue(joinedText, f.value, atom)) continue
      }
      out.push({ ...f, sources: validSources })
    }
  }
  return out
}

function officeOfText(text) {
  const m = String(text || '').match(
    /^\s*([a-z][a-z ]{1,35}?)\s*(?:\([^)]*\))?\s*:/i,
  )
  if (!m) return null
  const label = m[1].trim().toLowerCase()
  return /\b(?:office|registrar|dean|committee|cell|board|council|department)\b/i.test(
    label,
  )
    ? label
    : null
}

function fieldTokens(field) {
  return String(field || '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !genericFieldWords.has(w))
}

function extractAnchoredNumber(text, anchor, refValue, target) {
  const esc = escapeRegex(anchor)
  const patterns = [
    new RegExp(
      '\\b' +
        esc +
        's?(?:\\s+(?:is|was|of|at|to|secured|scored|earned|has|holds|:|=))?\\s+(\\d+(?:\\.\\d+)?)(?:\\s*%)?(?!\\d)',
      'gi',
    ),
    new RegExp(
      '(?<![\\d.])(\\d+(?:\\.\\d+)?)(?:\\s*%)?\\s+' + esc + 's?\\b',
      'gi',
    ),
  ]
  const allowYear =
    (refValue >= 1900 && refValue <= 2100) ||
    (target >= 1900 && target <= 2100) ||
    /year|batch|graduat/i.test(anchor)
  const found = new Set()
  for (const re of patterns) {
    for (const m of text.matchAll(re)) {
      const v = Number(m[1])
      if (!Number.isFinite(v)) continue
      if (!allowYear && Number.isInteger(v) && v >= 1900 && v <= 2100) continue
      found.add(v)
    }
  }
  return found.size === 1 ? [...found][0] : null
}

function recoverSiblingConflicts(atom, facts, docs, policy, student) {
  if (!student || !facts.length) return facts
  if (atom.op === '=' && (atom.target === 0 || atom.target === 1)) return facts
  const best = Math.max(...facts.map((f) => f.rank))
  if (best !== 2) return facts
  const live = facts.filter((f) => f.rank === 2 && f.sources.length === 1)
  if (!live.length) return facts
  if (new Set(live.map((f) => f.value)).size > 1) return facts
  const base = live[0]
  const baseText = docs[base.sources[0] - 1]?.text
  if (typeof baseText !== 'string') return facts
  const baseOffice = officeOfText(baseText)
  if (!baseOffice) return facts
  const tokens = fieldTokens(atom.field)
  const nonNumeric = tokens.filter((w) => !/^\d+$/.test(w))
  if (!nonNumeric.length) return facts
  const anchor = nonNumeric[nonNumeric.length - 1]
  const used = new Set(facts.flatMap((f) => f.sources))
  const policySet = new Set(Array.isArray(policy) ? policy : [])
  const markedDocs = markNames(
    `Does ${student.name}${student.roll ? ' (roll ' + student.roll + ')' : ''} qualify?`,
    docs.map((d) => ({ id: d.id, text: d.text || '' })),
  )
  const extra = []
  for (let i = 0; i < docs.length; i++) {
    const pos = i + 1
    if (used.has(pos) || policySet.has(pos)) continue
    const raw = docs[i]?.text
    if (typeof raw !== 'string') continue
    if (officeOfText(raw) !== baseOffice) continue
    if (isUnofficial(raw, true) || isUnpublished(raw, atom.field)) continue
    if (correctionCue.test(raw)) continue
    if (
      /\b(?:final policy|draft policy|minimum|maximum|requires?|at least|at most|cutoff|threshold|unchanged|archive|mock|practice|previous|formerly|expired|cancelled|canceled|in\s+20\d\d\s+only)\b/i.test(
        raw,
      )
    )
      continue
    const marked = markedDocs[i].text
    if (student.roll && !marked.toLowerCase().includes(student.roll.toLowerCase()))
      continue
    if (!mentionsStudent(marked, student)) continue
    const rawLower = raw.toLowerCase()
    if (!nonNumeric.every((tok) => rawLower.includes(tok))) continue
    const val = extractAnchoredNumber(raw, anchor, base.value, atom.target)
    if (val === null || near(val, base.value)) continue
    extra.push({ sources: [pos], rank: 2, value: val })
  }
  return extra.length ? [...facts, ...extra] : facts
}

export function resolveFacts(atom, facts, docs, policy, question) {
  const student = extractStudent(question)
  facts = normalizeObservations(atom, facts, docs, policy, student)
  const type = fieldPattern(atom.field)
  const text = (f) => docs[f.sources[0] - 1].text || ''
  // The same named office has the same weight on both sides of a dispute.
  const office = (f) => {
    if (f.sources.length !== 1 || f.rank >= 3) return null
    return officeOfText(text(f))
  }
  const official = new Set(
    facts
      .filter((f) => f.rank === 2)
      .map(office)
      .filter(Boolean),
  )
  facts = facts.map((f) =>
    f.rank === 1 && official.has(office(f)) ? { ...f, rank: 2 } : f,
  )
  const corrections = facts.filter(
    (f) => f.rank === 3 && f.sources.length === 1,
  )
  const filtered = facts.filter((f) => {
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
  return recoverSiblingConflicts(atom, filtered, docs, policy, student)
}

// Bind the operator to the actual calendar date (or date+time) in the cited policy.
// Skip ambiguous dates or rules containing incompatible directions.
export function dateOperator(atom, policy, docs) {
  const key = String(atom.target)
  if (
    !/^(?:19|20)\d{6}(?:\d{4})?$/.test(key) ||
    !['<', '<=', '>', '>='].includes(atom.op)
  )
    return atom.op
  const operators = new Set()
  for (const id of policy) {
    const text = docs[id - 1].text || ''
    for (const [, cue, rawDate, rawTime, ampm] of text.matchAll(
      /\b(on or before|no later than|before|by|on or after|no earlier than|after)\s+(\d{4}-\d{2}-\d{2}|\d{1,2} [a-z]{3,9} \d{4}|[a-z]{3,9} \d{1,2},? \d{4})(?:[\s,]+(?:at\s+)?(\d{1,2}:\d{2})(?:\s*(am|pm))?)?\b/gi,
    )) {
      const date = new Date(rawDate + ' UTC')
      if (!Number.isFinite(date.valueOf())) continue
      const ymd = date.toISOString().slice(0, 10).replaceAll('-', '')
      const hhmm = parseTime(rawTime, ampm)
      const full = key.length === 12 && hhmm ? ymd + hhmm : ymd
      if (full !== key) continue
      const word = cue.toLowerCase()
      operators.add(
        word === 'before'
          ? '<'
          : word === 'after'
            ? '>'
            : /on or after|no earlier/.test(word)
              ? '>='
              : '<=',
      )
    }
  }
  const [op] = operators
  return operators.size === 1 && op[0] === atom.op[0] ? op : atom.op
}

function direction(op) {
  return op[0]
}

export function collectAtoms(node) {
  if (!node) return []
  if (Array.isArray(node.all)) return node.all.flatMap(collectAtoms)
  if (Array.isArray(node.any)) return node.any.flatMap(collectAtoms)
  return node.op !== undefined ? [node] : []
}

function singleAtom(clause) {
  let cur = clause
  while (cur && !cur.op) {
    const kids = cur.any || cur.all
    if (!Array.isArray(kids) || kids.length !== 1) return null
    cur = kids[0]
  }
  return cur?.op ? cur : null
}

const standaloneFinalDisqualifiers =
  /\b(?:draft|correction|amendment|supersed\w*|replac\w*|unless|except|waiv\w*|only if|see|refer|section|clause|part|supplement|addendum)\b/i

const policyMetaWords = new Set([
  'time',
  'date',
  'deadline',
  'submitted',
  'submission',
  'active',
  'earned',
  'level',
  'value',
  'number',
])

function policyStatesAtom(atom, docIndex, policy, docs) {
  const s = docs[docIndex - 1]?.text
  if (typeof s !== 'string') return false
  if (!/\bfinal\b/i.test(s) || standaloneFinalDisqualifiers.test(s)) return false
  const rawTokens = fieldTokens(atom.field).filter((w) => !/^\d+$/.test(w))
  const coreTokens = rawTokens.filter((w) => !policyMetaWords.has(w))
  const checkTokens = coreTokens.length ? coreTokens : rawTokens
  const type = fieldPattern(atom.field)
  const lower = s.toLowerCase()
  if (checkTokens.length) {
    if (!checkTokens.every((tok) => lower.includes(tok.replace(/s$/, ''))))
      return false
  } else if (!type || !type.test(s)) {
    return false
  }
  if (atom.op === '=' && atom.target === 0) {
    if (!/backlog/i.test(atom.field || '')) return false
    return (
      /\b(?:zero|0|nil|backlog-?free|no\s+(?:active\s+)?backlogs?)\b/i.test(s) &&
      !/\b(?:at most|up to|maximum|max)\s+(?:[1-9]|one|two|three)\b/i.test(s)
    )
  }
  if (atom.op === '=' && atom.target === 1) return false
  if (!contains(s, atom.target)) return false
  const key = String(atom.target)
  if (/^(?:19|20)\d{6}(?:\d{4})?$/.test(key)) {
    const singleOp = dateOperator(atom, [docIndex], docs)
    const combinedOp = dateOperator(atom, policy, docs)
    if (singleOp !== combinedOp) return false
    // Ensure policy explicitly carried a direction cue for this date/time.
    const others = policy.filter((id) => id !== docIndex)
    if (others.length && dateOperator(atom, others, docs) !== singleOp)
      return false
  }
  return true
}

function evalStateWithOnlyAtom(node, targetAtom) {
  if (Array.isArray(node.all)) {
    return Math.min(...node.all.map((c) => evalStateWithOnlyAtom(c, targetAtom)))
  }
  if (Array.isArray(node.any)) {
    return Math.max(...node.any.map((c) => evalStateWithOnlyAtom(c, targetAtom)))
  }
  return node.field === targetAtom.field &&
    node.op === targetAtom.op &&
    node.target === targetAtom.target
    ? -1
    : 0
}

// When a clause cites multiple standalone FINAL notices (e.g. Notice A vs Notice B
// disagreeing on CGPA) and a single agreed requirement alone decides the clause,
// return individual policy singletons so minimal-proof search cites only one notice.
export function singlePolicyAlternatives(policy, node, atomStates, docs) {
  if (!Array.isArray(policy) || policy.length < 2) return null
  if (
    !policy.every((id) => {
      const s = docs[id - 1]?.text
      return (
        typeof s === 'string' &&
        /\bfinal\b/i.test(s) &&
        !standaloneFinalDisqualifiers.test(s)
      )
    })
  )
    return null
  const refutingAtoms = atomStates.filter(({ atom, state }) => state === -1)
  for (const { atom } of refutingAtoms) {
    if (evalStateWithOnlyAtom(node, atom) !== -1) continue
    if (policy.every((id) => policyStatesAtom(atom, id, policy, docs))) {
      return policy.map((id) => [id])
    }
  }
  return null
}

// Reconcile competing versions only for the same single numeric test.
// Independent tests (including upper and lower bounds) remain in force.
export function resolveRules(clauses, docs) {
  // A student correction may be misclassified as both a rule and an
  // observation. Drop it from policy provenance only when an independent
  // policy remains and the correction contains no policy language.
  const cleaned = clauses.map((c) => {
    if (c.policy.length === 1) return c
    const ids = new Set(
      collectAtoms(c).flatMap((a) => a.observations.flatMap((o) => o.sources)),
    )
    const text = (i) => docs[i - 1].text || ''
    const policy = c.policy.filter(
      (i) =>
        !ids.has(i) ||
        !/\bofficial correction\b/i.test(text(i)) ||
        /\b(?:policy|policies|requirements?|minimum|maximum|threshold|requires?|cutoff|waiv\w*|exempt\w*|rule|eligible|eligibility|at least|at most|unless|except)\b|[<>]/i.test(
          text(i),
        ),
    )
    return policy.some((i) =>
      /\b(?:final|policy|requires?|minimum|maximum|eligibility)\b/i.test(
        text(i),
      ),
    )
      ? { ...c, policy }
      : c
  })
  return cleaned.map((c) => {
    const a = singleAtom(c)
    if (!a) return c
    const type = fieldPattern(a.field)
    if (type && c.policy.length > 1) {
      const text = (i) => docs[i - 1]?.text || ''
      const directPolicies = c.policy.filter((i) => {
        const s = text(i)
        return (
          type.test(s) &&
          /\b(?:policy|final|requires?|must|minimum|maximum|ineligible|eligible|at least|at most|cutoff|threshold)\b/i.test(
            s,
          )
        )
      })
      if (
        directPolicies.length &&
        c.policy.every(
          (i) =>
            directPolicies.includes(i) ||
            (!type.test(text(i)) &&
              !/\b(?:unless|except|waiv\w*|amend\w*|correction|see|refer|section|clause|part)\b/i.test(
                text(i),
              )),
        )
      ) {
        c = { ...c, policy: directPolicies }
      }
    }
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
    const finals = (rule) => {
      const atomNode = singleAtom(rule)
      return rule.policy.filter((i) => {
        const s = text(i)
        return (
          /\bfinal\b/i.test(s) &&
          !/\b(?:draft|supersed\w*|replac\w*|correction|amendment)\b/i.test(
            s,
          ) &&
          type.test(s) &&
          contains(s, atomNode.target)
        )
      })
    }
    const current = finals(c)
    if (!current.length) return c
    const peer = cleaned.find((other) => {
      const b = singleAtom(other)
      return (
        b &&
        a.field?.toLowerCase() === b.field?.toLowerCase() &&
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
