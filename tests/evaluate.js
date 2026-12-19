import { analyse, defaultModel } from '../lib/gemini.js'
import { score } from './score.js'
import { dev, holdout, fresh } from './cases.js'
import { unseen } from './unseen.js'
import { writeFileSync } from 'node:fs'
const [split = 'dev', mode = 'hybrid', model = defaultModel] =
  process.argv.slice(2)
if (
  !['dev', 'holdout', 'fresh', 'unseen'].includes(split) ||
  !['hybrid', 'direct'].includes(mode) ||
  !/^gemini-[\w.-]+$/.test(model)
)
  throw Error('Invalid options')
const rows = []
for (const fixture of { dev, holdout, fresh, unseen }[split]) {
  const stats = {},
    start = Date.now()
  let out, error
  try {
    out = await analyse(fixture.input, { model, mode, stats })
  } catch (e) {
    error = e.status ? e.message : 'Evaluation failed'
  }
  const row = {
    id: fixture.input.case_id,
    ms: Date.now() - start,
    ...stats,
    ...score(out, fixture),
    out,
    error,
  }
  console.log(
    row.id,
    row.score,
    row.ms,
    row.tokens,
    error || JSON.stringify(out),
  )
  rows.push(row)
  if (error && rows.filter((r) => r.error).length >= 2) {
    console.log('Aborting failed run')
    process.exit(1)
  }
  await new Promise((done) => setTimeout(done, 5000))
}
const mean = Object.fromEntries(
  [
    'score',
    'correct',
    'evidence',
    'exact',
    'invalid',
    'ms',
    'tokens',
    'input',
  ].map((k) => [k, rows.reduce((s, r) => s + r[k], 0) / rows.length]),
)
console.log(mean)
writeFileSync(
  'results/' + [split, mode, model].join('-') + '.json',
  JSON.stringify({ model, mode, split, mean, rows }, null, 2) + '\n',
)
