import { dateOperator, resolveFacts, resolveRules } from './authority.js'
export class Failure extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}
export const decisions = ['eligible', 'ineligible', 'insufficient_info']
const validText = (v, n) => typeof v === 'string' && v.trim() && v.length <= n
export function normalize(input) {
  const bad = () => {
    throw new Failure(
      400,
      'Supply a case ID, question and 1–60 records with unique IDs and text.',
    )
  }
  const id = input?.case_id ?? input?.caseId ?? input?.id
  const question = input?.question ?? input?.query
  const docs = input?.documents ?? input?.records ?? input?.docs
  if (
    !(validText(id, 128) || Number.isSafeInteger(id)) ||
    !validText(question, 1500) ||
    !Array.isArray(docs) ||
    docs.length < 1 ||
    docs.length > 60
  )
    bad()
  const seen = new Set()
  const documents = docs.map((d) => {
    const id = d?.id ?? d?.doc_id ?? d?.document_id ?? d?.docId
    const text = d?.text ?? d?.content ?? d?.body
    if (!validText(id, 128) || seen.has(id) || !validText(text, 5000)) bad()
    seen.add(id)
    return { id, text }
  })
  return { case_id: id, question, documents }
}
export function valid(result, docs) {
  const ids = result?.evidence
  return (
    decisions.includes(result?.decision) &&
    Object.keys(result).length === 2 &&
    Array.isArray(ids) &&
    ids.length >= 1 &&
    ids.length <= 5 &&
    new Set(ids).size === ids.length &&
    ids.every((id) => docs.some((d) => d.id === id))
  )
}
function check(ok) {
  if (!ok) throw new Failure(502, 'Unusable reasoning response.')
}
const ops = {
  '=': (a, b) => a === b,
  '!=': (a, b) => a !== b,
  '>': (a, b) => a > b,
  '>=': (a, b) => a >= b,
  '<': (a, b) => a < b,
  '<=': (a, b) => a <= b,
}
export const operators = Object.keys(ops)
const unique = (a) => [...new Set(a)].sort((a, b) => a - b)
const compare = (a, b) =>
  a.length - b.length || JSON.stringify(a).localeCompare(JSON.stringify(b))

// Maintain only inclusion-minimal candidate sets. A superset can never
// make a smaller proof after union with any future set.
function prune(sets) {
  const out = []
  for (const s of sets.sort(compare)) {
    if (s.length <= 5 && !out.some((t) => t.every((i) => s.includes(i))))
      out.push(s)
    if (out.length > 3000)
      throw new Failure(422, 'Proof search budget exceeded.')
  }
  return out
}
function join(parts) {
  return parts.reduce(
    (acc, part) =>
      prune(acc.flatMap((a) => part.map((b) => unique([...a, ...b])))),
    [[]],
  )
}
export function prove(plan, docs) {
  function refs(ids) {
    check(
      Array.isArray(ids) &&
        ids.length &&
        ids.every((i) => Number.isInteger(i) && i > 0 && i <= docs.length) &&
        new Set(ids).size === ids.length,
    )
    return ids
  }
  function atom(test, policy) {
    const { target } = test
    const op = dateOperator(test, policy, docs)
    const facts = resolveFacts(test, test.observations, docs)
    if (!facts.length) return { state: 0, sets: [[]] }
    const best = Math.max(...facts.map((f) => f.rank))
    const live = facts.filter((f) => f.rank === best)
    if (new Set(live.map((f) => f.value)).size > 1) {
      const pairs = live.flatMap((a, i) =>
        live
          .slice(i + 1)
          .filter((b) => a.value !== b.value)
          .map((b) => unique([...a.sources, ...b.sources])),
      )
      return { state: 0, sets: prune(pairs) }
    }
    return {
      state: ops[op](live[0].value, target) ? 1 : -1,
      sets: prune(live.map((f) => f.sources)),
    }
  }
  check(Array.isArray(plan?.clauses) && plan.clauses.length)
  for (const clause of plan.clauses) {
    check(clause)
    const { policy, any } = clause
    refs(policy)
    check(Array.isArray(any) && any.length)
    for (const test of any) {
      check(
        test &&
          (test.field === undefined || typeof test.field === 'string') &&
          operators.includes(test.op) &&
          Array.isArray(test.observations) &&
          Number.isFinite(test.target),
      )
      for (const o of test.observations) {
        check(o && Number.isFinite(o.value) && [1, 2, 3].includes(o.rank))
        refs(o.sources)
      }
    }
  }
  const clauses = resolveRules(plan.clauses, docs).map(({ policy, any }) => {
    const atoms = any.map((test) => atom(test, policy))
    const state = Math.max(...atoms.map((a) => a.state))
    const choices =
      state === 1
        ? atoms.filter((a) => a.state === 1).flatMap((a) => a.sets)
        : join(atoms.map((a) => a.sets))
    return { state, sets: join([[policy], choices]) }
  })
  const state = Math.min(...clauses.map((c) => c.state))
  const options =
    state === 1
      ? join(clauses.map((c) => c.sets))
      : prune(clauses.filter((c) => c.state === state).flatMap((c) => c.sets))
  if (!options.length)
    throw new Failure(422, 'No complete proof within five records.')
  const result = {
    decision:
      state === 1
        ? 'eligible'
        : state === -1
          ? 'ineligible'
          : 'insufficient_info',
    evidence: options[0].map((i) => docs[i - 1].id),
  }
  check(valid(result, docs))
  return result
}
