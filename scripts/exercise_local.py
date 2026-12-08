"""Exercise the real app API. No mocks, no external inference endpoint."""

import argparse
import http.cookiejar
import json
from pathlib import Path
import time
import urllib.request

parser = argparse.ArgumentParser()
parser.add_argument("--url", default="http://127.0.0.1:8765/")
parser.add_argument("--setup", action="store_true")
parser.add_argument("--mode", choices=["auto", "instant", "comfort", "reflect", "deep"])
parser.add_argument(
    "--prompt",
    default="Réponds en français : quel est le résultat de 17 multiplié par 23 ? Explique brièvement ton calcul.",
)
parser.add_argument("--output", type=Path)
args = parser.parse_args()
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
opener.open(args.url).close()


def request(route, payload=None):
    req = urllib.request.Request(
        args.url + "api/" + route,
        data=json.dumps(payload).encode() if payload is not None else None,
        headers={"X-Noma-Client": "1", "Content-Type": "application/json"},
    )
    return opener.open(req, timeout=180)


if args.setup:
    with request("setup", {}) as response:
        print(response.read().decode(), flush=True)
    previous = None
    while True:
        with request("status") as response:
            state = json.load(response)
        job = state["job"]
        key = (job["phase"], int(job.get("progress", 0)) // 10)
        if key != previous:
            print(json.dumps(job, ensure_ascii=True), flush=True)
            previous = key
        if not job["active"]:
            if job["phase"] != "ready":
                raise SystemExit(1)
            if args.output:
                args.output.parent.mkdir(exist_ok=True, parents=True)
                args.output.write_text(
                    json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8"
                )
            break
        time.sleep(1)

if args.mode:
    text = ""
    events = []
    event = ""
    with request(
        "chat", {"mode": args.mode, "messages": [{"role": "user", "content": args.prompt}]}
    ) as response:
        for raw in response:
            line = raw.decode("utf-8").strip()
            if line.startswith("event: "):
                event = line[7:]
            elif line.startswith("data: "):
                data = json.loads(line[6:])
                if event == "token":
                    text += data["text"]
                elif event != "thinking":
                    print(event, json.dumps(data, ensure_ascii=True), flush=True)
                    events.append({"event": event, "data": data})
                if event == "error":
                    raise SystemExit(1)
    print("ANSWER", json.dumps(text, ensure_ascii=True), flush=True)
    if not text:
        raise SystemExit("No answer received")
    if args.output:
        args.output.parent.mkdir(exist_ok=True, parents=True)
        args.output.write_text(
            json.dumps(
                dict(mode=args.mode, prompt=args.prompt, answer=text, events=events),
                ensure_ascii=False,
                indent=2,
            ),
            encoding="utf-8",
        )
