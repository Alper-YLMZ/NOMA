"""Run identical synthetic tasks through a local product endpoint. No external API or upload."""

import argparse
import http.client
import json
import os
from pathlib import Path
import random
import statistics
import sys
import time

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend import benchmarks
from backend.benchmark_cases import EXTENDED_CASES, score


def trial(port, model, prompt, cap, token):
    client = http.client.HTTPConnection("127.0.0.1", port, timeout=180)
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    started = time.monotonic()
    try:
        client.request(
            "POST",
            "/v1/chat/completions",
            json.dumps(
                {
                    "model": model,
                    "messages": [{"role": "user", "content": prompt}],
                    "stream": True,
                    "max_tokens": cap,
                }
            ),
            headers,
        )
        response = client.getresponse()
        if response.status != 200:
            raise ValueError(f"Local endpoint returned HTTP {response.status}")
        parts, first, finish = [], None, None
        for line in response:
            if not line.startswith(b"data:"):
                continue
            data = line[5:].strip()
            if data == b"[DONE]":
                break
            message = json.loads(data)
            if message.get("error"):
                raise ValueError("The local engine failed.")
            for choice in message.get("choices", []):
                text = choice.get("delta", {}).get("content") or ""
                if text.strip() and first is None:
                    first = time.monotonic() - started
                parts.append(text)
                finish = choice.get("finish_reason") or finish
        if not finish:
            raise ValueError("Incomplete event stream")
        return {
            "answer": "".join(parts),
            "first_visible_s": first,
            "wall_s": time.monotonic() - started,
            "finish": finish,
        }
    finally:
        client.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--product", choices=["noma", "lm-studio", "ollama"], required=True)
    parser.add_argument("--port", type=int, required=True)
    parser.add_argument("--model", required=True)
    parser.add_argument("--repeats", type=int, choices=range(1, 11), default=3)
    parser.add_argument("--suite", choices=["quick", "extended"], default="quick")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if args.output.exists():
        parser.error("Choose a new report path.")
    cases = list(benchmarks.CASES)
    if args.suite == "extended":
        cases.extend(EXTENDED_CASES)
    report = {
        "product": args.product,
        "model": args.model,
        "protocol": "noma-product-wall-v1",
        "suite": args.suite,
        "repeats": args.repeats,
        "sampling": "product defaults",
        "warmup": "none; first request recorded separately",
        "runs": [],
    }
    token = os.environ.get("NOMA_COMPARISON_KEY") if args.product == "noma" else None
    for repeat in range(args.repeats):
        order = cases.copy()
        random.Random(42 + repeat).shuffle(order)
        for key, prompt, expected in order:
            started = time.monotonic()
            try:
                row = trial(
                    args.port,
                    args.model,
                    prompt,
                    48 if args.suite == "quick" or key == "prose" else 384,
                    token,
                )
                row["correct"] = score(row["answer"], expected, benchmarks.correct)
            except (OSError, ValueError, http.client.HTTPException) as error:
                row = {
                    "error": str(error),
                    "wall_s": time.monotonic() - started,
                    "correct": False if expected is not None else None,
                }
            report["runs"].append({"case": key, "repeat": repeat, **row})
    complete = [r for r in report["runs"] if "error" not in r]
    scored = [r for r in report["runs"] if r["correct"] is not None]
    report["summary"] = {
        "passed": sum(r["correct"] for r in scored),
        "scored": len(scored),
        "completed": len(complete),
        "total_wall_s": sum(r["wall_s"] for r in report["runs"]),
        "median_wall_s": statistics.median(r["wall_s"] for r in complete) if complete else None,
    }
    args.output.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(report["summary"]))
    return len(complete) != len(report["runs"])


if __name__ == "__main__":
    raise SystemExit(main())
