const $ = (id) => document.getElementById(id)
let revision = 0
function records(list) {
  $('records').replaceChildren()
  $('count').textContent =
    list.length + ' record' + (list.length === 1 ? '' : 's')
  for (const row of list.slice(0, 60)) {
    const item = document.createElement('article')
    const tag = document.createElement('b')
    tag.textContent = row.id
    item.append(tag, document.createTextNode(row.text))
    $('records').append(item)
  }
}
function packet() {
  const docs = JSON.parse($('docs').value)
  if (!Array.isArray(docs) || !docs.length || docs.length > 60) throw Error()
  const documents = docs.map((d) => ({
    id: d.id ?? d.doc_id ?? d.document_id ?? d.docId,
    text: d.text ?? d.content ?? d.body,
  }))
  if (
    documents.some(
      (d) => typeof d.id !== 'string' || typeof d.text !== 'string',
    )
  )
    throw Error()
  return { case_id: $('case').value, question: $('question').value, documents }
}
function reset() {
  revision++
  $('error').textContent = ''
  $('title').textContent = 'Record preview'
  $('hint').hidden = false
  $('decision').hidden = $('output').hidden = true
  $('copy').textContent = 'Copy JSON'
  try {
    records(packet().documents)
  } catch {
    records([])
  }
}
function load(data) {
  if (!Array.isArray(data)) {
    $('case').value = data.case_id ?? data.caseId ?? data.id ?? ''
    $('question').value = data.question ?? data.query ?? ''
    data = data.documents ?? data.docs ?? data.records
  }
  if (!Array.isArray(data)) throw Error()
  $('docs').value =
    '[\n  ' + data.map((d) => JSON.stringify(d)).join(',\n  ') + '\n]'
  reset()
}
$('sample').onclick = async () => {
  try {
    load(await (await fetch('/sample.json')).json())
  } catch {
    $('error').textContent = 'Sample unavailable.'
  }
}
$('upload').onclick = () => $('file').click()
$('file').onchange = async () => {
  const file = $('file').files[0]
  if (!file) return
  try {
    if (file.size > 96000) throw Error()
    load(JSON.parse(await file.text()))
  } catch {
    $('error').textContent =
      'Upload a JSON packet or records array under 96 KB.'
  }
  $('file').value = ''
}
$('form').oninput = reset
$('form').onsubmit = async (e) => {
  e.preventDefault()
  reset()
  const current = revision
  let input
  try {
    input = packet()
  } catch {
    $('error').textContent =
      'Enter a JSON array of 1–60 records with ID and text.'
    return
  }
  $('submit').disabled = true
  $('submit').textContent = 'Analysing…'
  try {
    const r = await fetch('/api/context-war', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input),
    })
    const out = await r.json()
    if (current !== revision) return
    if (!r.ok) {
      $('error').textContent = out.error || 'Analysis failed.'
      return
    }
    $('title').textContent = 'Selected evidence'
    $('decision').className = out.decision
    $('decision').textContent = {
      eligible: 'Eligible',
      ineligible: 'Ineligible',
      insufficient_info: 'Insufficient information',
    }[out.decision]
    records(out.evidence.map((id) => input.documents.find((d) => d.id === id)))
    $('hint').hidden = true
    $('decision').hidden = $('output').hidden = false
    document.querySelector('pre').textContent = JSON.stringify(out, null, 2)
    if (innerWidth <= 760) $('title').scrollIntoView()
  } catch {
    if (current === revision)
      $('error').textContent = 'Analysis unavailable. Please retry.'
  } finally {
    $('submit').disabled = false
    $('submit').textContent = 'Analyse case →'
  }
}
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(
      document.querySelector('pre').textContent,
    )
    $('copy').textContent = 'Copied'
  } catch {
    $('copy').textContent = 'Select JSON manually'
  }
}
$('sample').click()
