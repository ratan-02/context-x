// Disambiguate longer personal names and same-name different-ID records.
// Retain every document, including any other facts in the same record.
const nonSurname =
  /^(?:Score|Attendance|Backlogs?|Degree|Branch|Registration|Status|Course|Active|Final|Current|Overall|Semester|Result|Grade|Graduation|Class|Placement|Roll|ID|CGPA|GPA|Aggregate|Percentile|Rank|Exam|Written|Work|Industry|Experience|Internship|Leave|Medical|Certificate|Certification|Portfolio|Waiver|Exemption|Notice|Record|Profile|Transcript)$/u

export function extractStudent(question) {
  if (typeof question !== 'string') return null
  const match = question.match(
    /^\s*(?:does|can|is|would|will)\s+([\p{L}'’-]+(?:\s+[\p{L}'’-]+){0,4}?)(?:\s*\(([^)]+)\)|\s*,\s*(?:roll|id|reg(?:istration)?(?:\s*(?:no\.?|number|id))?)?\s*[:#-]?\s*([A-Z0-9-]*\d[A-Z0-9-]*)\s*,?)?\s+(?:qualify|join|apply|meet|eligible|be eligible|satisfy|pass|clear)\b/iu,
  )
  if (!match) return null
  const name = match[1].trim()
  let roll = match[3] || null
  if (!roll && match[2]) {
    const idInParen = match[2].match(
      /(?:roll(?:\s*(?:no\.?|number))?|reg(?:istration)?(?:\s*(?:no\.?|number|id))?|id)?\s*[:#-]?\s*([A-Z0-9-]*\d[A-Z0-9-]*)/i,
    )
    if (idInParen) roll = idInParen[1]
  }
  return { name, roll }
}

export function markNames(question, documents) {
  const info = extractStudent(question)
  if (!info) return documents
  const { name, roll } = info

  const quoted = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
  const longerNamePattern = new RegExp(
    '(?<![\\p{L}\\p{N}])' +
      quoted +
      '\\s+((?:\\p{Lu}\\p{Ll}+[\\p{L}’\\x27-]*\\s+){1,3})(?=has\\b|holds\\b|is\\b|had\\b|now\\b|was\\b|studies\\b|scored\\b|submitted\\b|applied\\b|registered\\b|graduated\\b|earned\\b|received\\b|completed\\b|C?GPA\\b|,?\\s*(?:roll|id|reg)\\b|\\(|[\'’]s\\b)',
    'gu',
  )
  const diffRollPattern = roll
    ? new RegExp(
        '(?<![\\p{L}\\p{N}])' +
          quoted +
          '(?:\\s*\\(\\s*(?:(?:roll|reg(?:istration)?|id)(?:\\s*(?:no\\.?|number|id))?\\s*[:#-]?)?\\s*([A-Z0-9-]*\\d[A-Z0-9-]*)\\s*\\)|\\s*,\\s*(?:roll|reg(?:istration)?|id)(?:\\s*(?:no\\.?|number|id))?\\s*[:#-]?\\s*([A-Z0-9-]*\\d[A-Z0-9-]*))',
        'giu',
      )
    : null

  return documents.map((d) => {
    let text = d.text.replace(longerNamePattern, (full, suffix) => {
      if (nonSurname.test(suffix.trim())) return full
      return '[different student: ' + suffix.trim() + '] '
    })
    if (diffRollPattern) {
      text = text.replace(diffRollPattern, (full, idA, idB) => {
        const found = (idA || idB || '').trim()
        if (!found || found.toLowerCase() === roll.toLowerCase()) return full
        return '[different student ID: ' + found + ']'
      })
    }
    return { ...d, text }
  })
}
