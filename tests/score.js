import { valid } from '../lib/proof.js'
export function score(out, { input, decision, sets }) {
  if (!valid(out, input.documents))
    return { invalid: 1, correct: 0, exact: 0, evidence: 0, score: 0 }
  const correct = Number(out.decision === decision)
  const evidence = Math.max(
    ...sets.map(
      (s) =>
        (120 * s.filter((id) => out.evidence.includes(id)).length) /
        (s.length + out.evidence.length),
    ),
  )
  return {
    invalid: 0,
    correct,
    exact: Number(evidence === 60),
    evidence,
    score: 40 * correct + evidence,
  }
}
