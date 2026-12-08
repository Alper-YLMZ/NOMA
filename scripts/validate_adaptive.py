"""Real integration checks. Run only against an isolated validation/ data directory."""

import argparse
import http.cookiejar
import json
from pathlib import Path
import threading
import time
import urllib.error
import urllib.request

p = argparse.ArgumentParser()
p.add_argument("--url", required=True)
p.add_argument("--output", type=Path, default=Path("validation/adaptive-v020.json"))
args = p.parse_args()
o = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
o.open(args.url).close()


def api(route, body=None):
    req = urllib.request.Request(
        args.url + "api/" + route,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"X-Noma-Client": "1", "Content-Type": "application/json"},
    )
    return o.open(req, timeout=240)


def value(route, body=None):
    with api(route, body) as r:
        return json.load(r)


def until(predicate, seconds=120):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        state = value("status")
        if predicate(state):
            return state
        time.sleep(0.2)
    raise RuntimeError("Timed out waiting for expected state")


def chat(payload, events):
    event = ""
    text = ""
    with api("chat", payload) as r:
        for raw in r:
            line = raw.decode().strip()
            if line.startswith("event: "):
                event = line[7:]
            elif line.startswith("data: "):
                data = json.loads(line[6:])
                events.append({"event": event, "data": data})
                if event == "error":
                    raise RuntimeError(data["message"])
                if event == "token":
                    text += data["text"]
    return text


state = value("status")
assert (
    Path(state["data_directory"])
    .resolve()
    .is_relative_to(Path(__file__).resolve().parents[1] / "validation")
), "Refuse to mutate a personal installation"
assert state["profile"] and not state["job"]["active"]
report = {}
try:
    value("preferences", {"preferences": {"theme": "dark"}, "profile": {}})
    value("model-choice", {"mode": "instant", "model_id": "9b"})
    state = until(lambda s: not s["job"]["active"])
    assert state["model_choices"].get("instant") == "9b", state["job"]
    events = []
    report["manual_answer"] = chat(
        {"mode": "auto", "messages": [{"role": "user", "content": "Bonjour !"}]}, events
    )
    plan = next(e["data"] for e in events if e["event"] == "plan")
    assert (
        plan["mode"] == "instant"
        and plan["model"] == state["profile"]["model"]["name"]
        and plan["automatic"] == "automatique"
    )
    report["manual_plan"] = plan
    print("MANUAL_CHOICE_OK", flush=True)
    value("model-choice", {"reset": True})
    assert not value("status")["model_choices"]
    events = []
    report["physics_answer"] = chat(
        {
            "mode": "auto",
            "messages": [
                {
                    "role": "user",
                    "content": "Un objet de 2 kg subit une accélération de 3 m/s². Quelle force en newtons ? Réponds uniquement par le nombre.",
                }
            ],
        },
        events,
    )
    plan = next(e["data"] for e in events if e["event"] == "plan")
    assert plan["mode"] == "reflect" and plan["model"] == state["profile"]["model"]["name"]
    report["physics_plan"] = plan
    print("PHYSICS_ROUTING_OK", flush=True)
    errors = []
    events = []

    def generate():
        try:
            report["pause_answer"] = chat(
                {
                    "mode": "deep",
                    "messages": [
                        {
                            "role": "user",
                            "content": "Rédige une analyse détaillée en quinze paragraphes des méthodes de résolution des problèmes de mécanique classique, avec des exemples et des vérifications d’unités.",
                        }
                    ],
                },
                events,
            )
        except Exception as exc:
            errors.append(str(exc))

    worker = threading.Thread(target=generate)
    worker.start()
    until(lambda s: s["generation"]["active"], 30)
    value("generation", {"paused": True})
    until(lambda s: s["generation"]["paused"], 10)
    time.sleep(1)
    value("generation", {"paused": False})
    until(lambda s: not s["generation"]["paused"], 10)
    report["manual_pause_resume"] = True
    state = value("status")
    if (state["resources"].get("gpu_c") or 0) >= 50:
        value("thermal-limits", {"cpu": 85, "gpu": 50})
        until(lambda s: s["generation"]["paused"], 15)
        value("thermal-limits", {"cpu": 85, "gpu": 83})
        until(lambda s: not s["generation"]["paused"], 10)
        report["thermal_pause_resume"] = True
    else:
        report["thermal_pause_resume"] = "Not tested: accessible GPU sensor below 50 C"
    value("cancel", {})
    worker.join(20)
    assert not worker.is_alive() and not errors, errors
    assert any(e["event"] == "done" and e["data"]["paused_seconds"] > 0 for e in events)
    print("PAUSE_RESUME_OK", flush=True)
    try:
        value("thermal-limits", {"cpu": 99, "gpu": 99})
    except urllib.error.HTTPError as error:
        assert error.code == 400
    else:
        raise AssertionError("Unsafe thresholds accepted")
    value("benchmark", {"models": ["9b", "ministral-3b"]})
    state = until(lambda s: not s["job"]["active"], 150)
    assert state["job"]["phase"] == "ready", state["job"]
    exported = value("benchmark-export")
    encoded = json.dumps(exported)
    for private in ["fingerprint", "user_profile", "data_directory", "api_key"]:
        assert private not in encoded
    report["benchmark_records"] = len(exported["records"])
    report["export"] = exported
    print("COMPARISON_EXPORT_OK", flush=True)
finally:
    value("thermal-limits", {"cpu": 85, "gpu": 83})
    if not value("status")["job"]["active"]:
        value("model-choice", {"reset": True})
args.output.parent.mkdir(exist_ok=True, parents=True)
args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
print("ADAPTIVE_INTEGRATION_PASSED", flush=True)
