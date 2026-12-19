"""Lightweight reproducible wrapper around tests/external/evaluate.py (Python 3.10+, stdlib only).

Subcommands
  validate                      offline validation (delegates to evaluate.py)
  live --output PATH            run evaluate.py --live (needs network access to the testing host)
  ingest --raw RAW --output RUN score raw first-attempt responses captured by the in-browser
                                runner (browser_runner.js) with evaluate.py's own parse() and score()
  metrics --run RUN --out PATH  compute METRICS.json from a run file

Scoring is never reimplemented: score(), parse(), validate() and BASELINE/URL come from evaluate.py.
"""
import argparse
import hashlib
import json
import statistics
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE.parent))
import evaluate as ev  # noqa: E402

FIXTURES = HERE / "fixtures.json"
STOP = {0, 401, 403, 429}


def load_fixtures(path=FIXTURES):
    fx = ev.parse(Path(path).read_text(encoding="utf-8-sig"))
    ev.validate(fx)
    return fx


def packet_sha16(packet):
    s = json.dumps(packet, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(s.encode("utf-8")).hexdigest()[:16]


def cmd_validate(a):
    return subprocess.call([sys.executable, str(HERE.parent / "evaluate.py"), str(a.fixtures)])


def cmd_live(a):
    return subprocess.call([sys.executable, str(HERE.parent / "evaluate.py"), str(a.fixtures),
                            "--live", "--output", str(a.output)])


def cmd_ingest(a):
    fx = load_fixtures(a.fixtures)
    by_id = {f["input"]["case_id"]: f for f in fx}
    raw = json.loads(Path(a.raw).read_text(encoding="utf-8"))
    rows = []
    for r in raw["rows"]:
        f = by_id[r["case_id"]]
        assert r["packet_sha16"] == packet_sha16(f["input"]), f"packet mismatch {r['case_id']}"
        status = r["status"]
        response = None
        ctype = (r.get("content_type") or "").split(";")[0].strip().lower()
        if status == 200 and ctype == "application/json" and r.get("body") is not None:
            try:
                response = ev.parse(r["body"].encode("utf-8")[:8192])
            except ValueError:
                response = None
        row = dict(case_id=r["case_id"], status=status, ms=r["ms"], response=response,
                   **ev.score(response, f))
        row.update(started_utc=r.get("started_utc"), packet_sha16=r["packet_sha16"])
        rows.append(row)
        if status in STOP or (status or 0) >= 500:
            break
    summary = dict(baseline=ev.BASELINE, endpoint=ev.URL, attempted=len(rows), planned=len(fx),
                   invalid=sum(not r["valid"] for r in rows),
                   correct=sum(r["correct"] for r in rows), exact=sum(r["exact"] for r in rows),
                   mean_score=sum(r["score"] for r in rows) / len(rows))
    out = Path(a.output)
    if out.exists():
        sys.exit("Use a new output path to preserve earlier attempts")
    with out.open("x", encoding="utf-8") as s:
        json.dump(dict(summary=summary, transport=raw.get("transport"), rows=rows), s, indent=2)
    print(json.dumps(summary))
    return 0


def cmd_metrics(a):
    fx = {f["input"]["case_id"]: f for f in load_fixtures(a.fixtures)}
    run = json.loads(Path(a.run).read_text(encoding="utf-8"))
    rows = run["rows"]
    n = len(rows)
    ms = [r["ms"] for r in rows if r["ms"] is not None]
    by_dec = {}
    for r in rows:
        d = fx[r["case_id"]]["decision"]
        b = by_dec.setdefault(d, dict(cases=0, correct=0, exact=0, score_sum=0.0))
        b["cases"] += 1
        b["correct"] += r["correct"]
        b["exact"] += r["exact"]
        b["score_sum"] += r["score"]
    for b in by_dec.values():
        b["mean_score"] = round(b.pop("score_sum") / b["cases"], 2)
    confusion = {}
    for r in rows:
        exp = fx[r["case_id"]]["decision"]
        got = r["response"]["decision"] if r["response"] else "INVALID"
        confusion.setdefault(exp, {}).setdefault(got, 0)
        confusion[exp][got] += 1
    m = dict(
        baseline=ev.BASELINE, endpoint=ev.URL, transport=run.get("transport"),
        planned=len(fx), attempted=n,
        valid=sum(r["valid"] for r in rows), invalid=sum(not r["valid"] for r in rows),
        decision_correct=sum(r["correct"] for r in rows),
        decision_accuracy=round(sum(r["correct"] for r in rows) / n, 4),
        exact_evidence_matches=sum(r["exact"] for r in rows),
        exact_evidence_rate=round(sum(r["exact"] for r in rows) / n, 4),
        mean_official_score=round(sum(r["score"] for r in rows) / n, 2),
        mean_evidence_score=round(sum(r["evidence_points"] for r in rows) / n, 2),
        http_status_counts={str(k): sum(r["status"] == k for r in rows) for k in sorted({r["status"] for r in rows})},
        infrastructure_failures=sum(r["status"] in STOP or (r["status"] or 0) >= 500 for r in rows),
        latency_ms=dict(min=min(ms), median=statistics.median(ms), mean=round(statistics.mean(ms)),
                        p90=sorted(ms)[max(0, int(0.9 * len(ms)) - 1)], max=max(ms)) if ms else None,
        by_expected_decision=by_dec, decision_confusion=confusion,
        failed_cases=[r["case_id"] for r in rows if r["score"] < 100],
    )
    Path(a.out).write_text(json.dumps(m, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(m, indent=2))
    return 0


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--fixtures", type=Path, default=FIXTURES)
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("validate")
    s = sub.add_parser("live"); s.add_argument("--output", type=Path, required=True)
    s = sub.add_parser("ingest"); s.add_argument("--raw", required=True); s.add_argument("--output", required=True)
    s = sub.add_parser("metrics"); s.add_argument("--run", required=True); s.add_argument("--out", required=True)
    a = p.parse_args()
    return dict(validate=cmd_validate, live=cmd_live, ingest=cmd_ingest, metrics=cmd_metrics)[a.cmd](a)


if __name__ == "__main__":
    sys.exit(main())
