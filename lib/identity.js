// Disambiguate a longer personal name only in clear student-record contexts.
// Retain every document, including any other facts in the same record.
export function markNames(question, documents) {
  const name = question.match(
    /^\s*(?:does|can|is|would|will)\s+([\p{L}'’-]+(?:\s+[\p{L}'’-]+){0,4}?)\s+(?:qualify|join|apply|meet|eligible|be eligible|satisfy)\b/iu,
  )?.[1]
  if (!name) return documents
  const quoted = name.replace(/\s+/g, '\\s+')
  const pattern = new RegExp(
    '(?<![\\p{L}\\p{N}])' +
      quoted +
      '\\s+((?:\\p{Lu}\\p{Ll}+[\\p{L}’\\x27-]*\\s+){1,3})(?=has\\b|holds\\b|is\\b|had\\b|now\\b|was\\b|studies\\b|scored\\b|submitted\\b|applied\\b|C?GPA\\b)',
    'gu',
  )
  return documents.map((d) => ({
    ...d,
    text: d.text.replace(pattern, (full, suffix) => {
      if (
        /^(?:Score|Attendance|Backlogs?|Degree|Branch|Registration|Status|Course|Active|Final|Current|Overall|Semester|Result|Grade|Graduation|Class|Placement|Roll|ID)\b/u.test(
          suffix,
        )
      )
        return full
      return '[different student: ' + suffix.trim() + '] '
    }),
  }))
}
