// In-browser paced runner used for the Claude live run (2026-12-19).
// Why: the tester's sandbox network allowlist blocked context-x-testing-v1.vercel.app, so the
// evaluator's urllib requests could not leave the sandbox. The identical packets were sent
// from a real browser tab opened on https://context-x-testing-v1.vercel.app (same origin, no CORS).
//
// Mirrors evaluate.py --live semantics: one sequential process, 55 s timeout, 20 s wait after
// each response before the next request, no retries, stop on status 0/401/403/429/>=500.
// The request body is JSON.stringify(packet) (compact separators); evaluate.py uses
// json.dumps defaults (", " / ": "). The JSON value is identical; only whitespace differs.
// Each row records a SHA-256 prefix of the exact body so claude_runner.py ingest can prove the
// sent packet equals the locked fixture input.
//
// Usage: open the testing site, set window.__P = [fixture.input, ...] (in fixture order), paste this,
// then read localStorage 'cx_run' and save it as {"transport": ..., "rows": [...]} for ingest.
(async () => {
  const sha16 = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))]
    .map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 16);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const rows = JSON.parse(localStorage.getItem('cx_run') || '[]');
  for (let i = rows.length; i < window.__P.length; i++) {
    if (i > 0) await sleep(20000);
    const p = window.__P[i], body = JSON.stringify(p), ph = await sha16(body);
    const ac = new AbortController(), to = setTimeout(() => ac.abort(), 55000);
    const t0 = performance.now(), started = new Date().toISOString();
    let status = 0, ctype = null, text = null, err = null;
    try {
      const r = await fetch('/api/context-war', {method: 'POST', headers: {'Content-Type': 'application/json'}, body, signal: ac.signal});
      status = r.status; ctype = r.headers.get('content-type'); text = (await r.text()).slice(0, 8192);
    } catch (e) { err = String(e); status = 0; }
    clearTimeout(to);
    rows.push({case_id: p.case_id, packet_sha16: ph, started_utc: started, status,
               ms: Math.round(performance.now() - t0), content_type: ctype, body: text, error: err});
    localStorage.setItem('cx_run', JSON.stringify(rows));
    if (status === 0 || status === 401 || status === 403 || status === 429 || status >= 500) break;
  }
})();
