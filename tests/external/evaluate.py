"""Python 3.10+. Validate fixtures offline by default. --live sends only inputs."""
import argparse
import json
from pathlib import Path
import time
import urllib.error
import urllib.request

BASELINE = "553ba2b212172caef35037444e718127dd2c03da"
URL = "https://context-x-testing-v1.vercel.app/api/context-war"
DECISIONS = ("eligible", "ineligible", "insufficient_info")


def unique_keys(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise ValueError("Duplicate JSON key")
    return obj


def parse(data):
    return json.loads(data, object_pairs_hook=unique_keys)


def evidence_ok(ids, known):
    return (isinstance(ids, list) and 1 <= len(ids) <= 5
            and all(isinstance(i, str) and i in known for i in ids)
            and len(set(ids)) == len(ids))


def score(response, fixture):
    """Accept parsed responses. Each expected set is independently scored."""
    known = {d["id"] for d in fixture["input"]["documents"]}
    if not (isinstance(response, dict) and set(response) == {"decision", "evidence"}
            and response["decision"] in DECISIONS
            and evidence_ok(response["evidence"], known)):
        return dict(valid=False, correct=False, exact=False, evidence_points=0, score=0)
    ids = set(response["evidence"])
    points = max(120 * len(ids.intersection(gold)) / (len(ids) + len(gold))
                 for gold in fixture["sets"])
    correct = response["decision"] == fixture["decision"]
    return dict(valid=True, correct=correct, exact=points == 60,
                evidence_points=points, score=40 * correct + points)


def text(value, limit):
    return isinstance(value, str) and value.strip() and len(value.encode("utf-16-le")) <= 2 * limit


def payload(packet):
    return json.dumps(packet, allow_nan=False, ensure_ascii=False).encode("utf-8")


def validate(fixtures):
    if not isinstance(fixtures, list) or not 1 <= len(fixtures) <= 30:
        raise ValueError("Use a JSON array with 1–30 fixtures")
    seen = set()
    for n, fixture in enumerate(fixtures, 1):
        try:
            p = fixture["input"]
            docs = p["documents"]
            ids = {d["id"] for d in docs}
            key = p["case_id"]
            ok = (set(p) == {"case_id", "question", "documents"}
                  and (text(key, 128) or type(key) is int and abs(key) < 2**53)
                  and key not in seen and text(p["question"], 1500)
                  and isinstance(docs, list) and len(docs) == len(ids) == 30
                  and all(set(d) == {"id", "text"} and text(d["id"], 128)
                          and text(d["text"], 5000) for d in docs)
                  and len(payload(p)) <= 96000
                  and fixture["decision"] in DECISIONS and isinstance(fixture["sets"], list)
                  and fixture["sets"] and all(evidence_ok(s, ids) for s in fixture["sets"]))
            if not ok:
                raise ValueError
            seen.add(key)
        except (ValueError, KeyError, TypeError) as exc:
            raise ValueError(f"Invalid fixture {n}. See TESTING_GUIDE.md") from exc


def request(packet):
    req = urllib.request.Request(URL, data=payload(packet),
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=55) as r:
            if r.status != 200 or r.headers.get_content_type() != "application/json":
                return r.status, None
            try:
                return r.status, parse(r.read(8192))
            except ValueError:
                return r.status, None
    except urllib.error.HTTPError as e:
        return e.code, None
    except OSError:
        return 0, None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("fixtures", type=Path)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--live", action="store_true")
    mode.add_argument("--offline", action="store_true", help="Score each fixture's response field")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    fixtures = parse(args.fixtures.read_text(encoding="utf-8-sig"))
    validate(fixtures)
    if not (args.live or args.offline):
        print(f"{len(fixtures)} valid fixtures. No network requests.")
        return
    if args.output and args.output.exists():
        parser.error("Use a new output path to preserve earlier attempts")
    rows = []
    for i, f in enumerate(fixtures):
        if i and args.live:
            time.sleep(20)
        start = time.monotonic()
        status, response = request(f["input"]) if args.live else (None, f.get("response"))
        elapsed = round((time.monotonic() - start) * 1000) if args.live else None
        row = dict(case_id=f["input"]["case_id"], status=status, ms=elapsed,
                   response=response, **score(response, f))
        rows.append(row)
        print(json.dumps(row), flush=True)
        if args.live and (status in (0, 401, 403, 429) or status >= 500):
            print("Stopped on service error. Coordinate before resuming unattempted cases.")
            break
    summary = dict(baseline=BASELINE, endpoint=URL if args.live else None,
                   attempted=len(rows), planned=len(fixtures),
                   invalid=sum(not r["valid"] for r in rows),
                   correct=sum(r["correct"] for r in rows), exact=sum(r["exact"] for r in rows),
                   mean_score=sum(r["score"] for r in rows) / len(rows))
    print(json.dumps(summary))
    if args.output:
        with args.output.open("x", encoding="utf-8") as stream:
            json.dump(dict(summary=summary, rows=rows), stream, indent=2)
    if summary["invalid"] or len(rows) != len(fixtures):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
