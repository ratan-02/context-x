import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
const git = (...args) =>
  execFileSync('git', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  })
const secrets = Object.values(
  parseEnv(readFileSync('.env.local', 'utf8')),
).filter((s) => s.length >= 16)
const check = (text) => {
  // Exact offline dummy in the independent Claude audit. Still scan raw
  // text against local secret values and all other patterns.
  const candidates = text.replace(/GEMINI_API_KEY\s*=\s*(['"])dummy-not-a-real-key\1/g, 'offline placeholder')
  if (
    secrets.some((s) => text.includes(s)) ||
    /(?:AIza|AQ\.|ghp_|github_pat_|vcp_)[\w-]{24,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|GEMINI_API_KEY\s*=\s*["']?[\w.-]{20,}/.test(
      candidates,
    )
  )
    throw Error('Potential secret detected')
}
git('check-ignore', '.env.local')
for (const file of git('ls-files', '-z').split('\0').filter(Boolean)) {
  if (file !== '.env.example' && /(^|\/)\.env|^\.vercel\//.test(file))
    throw Error('Environment metadata tracked')
  check(git('show', ':' + file))
}
if (git('branch', '--list').trim()) check(git('log', '--all', '-p'))
console.log('Index and available Git history passed local secret checks.')
