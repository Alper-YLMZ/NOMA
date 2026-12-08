"""Explicit real-model integration checks against a running local NOMA instance."""

import argparse
import base64
import http.cookiejar
import io
import json
from pathlib import Path
import socket
import urllib.error
import urllib.request

from PIL import Image

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--port", type=int, default=8765)
parser.add_argument("--output", type=Path, default=Path("validation/features-real.json"))
args = parser.parse_args()
URL = f"http://127.0.0.1:{args.port}/"
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
opener.open(URL).close()


def api(route, body=None):
    request = urllib.request.Request(
        URL + "api/" + route,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"X-Noma-Client": "1", "Content-Type": "application/json"},
    )
    return opener.open(request, timeout=200)


def value(route, body=None):
    with api(route, body) as response:
        return json.load(response)


def chat(payload):
    text = ""
    events = []
    event = ""
    with api("chat", payload) as response:
        for raw in response:
            line = raw.decode().strip()
            if line.startswith("event: "):
                event = line[7:]
            elif line.startswith("data: "):
                data = json.loads(line[6:])
                if event == "error":
                    raise RuntimeError(data["message"])
                if event == "token":
                    text += data["text"]
                elif event != "thinking":
                    events.append({"event": event, "data": data})
    if not text:
        raise RuntimeError("Empty answer")
    return {"answer": text, "events": events}


def main():
    report = {}
    state = value("status")
    validation = (Path(__file__).resolve().parents[1] / "validation").resolve()
    if not Path(state["data_directory"]).resolve().is_relative_to(validation):
        raise SystemExit("Use an isolated NOMA profile below validation/.")
    if not args.output.resolve().is_relative_to(validation) or args.output.exists():
        raise SystemExit("Choose a new report path inside validation/.")
    if state["job"]["active"]:
        raise SystemExit("Preparation is still running; retry when ready.")
    report["resources"] = state["resources"]
    report["auto"] = chat({"mode": "auto", "messages": [{"role": "user", "content": "Bonjour !"}]})
    print("AUTO_OK", flush=True)
    if state.get("vision_ready"):
        stream = io.BytesIO()
        Image.new("RGB", (256, 256), (245, 15, 20)).save(stream, format="PNG")
        image = "data:image/png;base64," + base64.b64encode(stream.getvalue()).decode()
        report["vision"] = chat(
            {
                "mode": "instant",
                "messages": [
                    {
                        "role": "user",
                        "content": "Quelle est la couleur dominante de cette image ? Réponds en français en un mot.",
                        "images": [image],
                    }
                ],
            }
        )
        if "rouge" not in report["vision"]["answer"].casefold():
            raise AssertionError(f"Image rouge mal identifiée : {report['vision']['answer']}")
        print(
            "VISION_ANSWER", json.dumps(report["vision"]["answer"], ensure_ascii=True), flush=True
        )
    created = []
    try:
        for title in (
            "Test NOMA : organiser un voyage au Japon",
            "Test NOMA : réparer un script Python",
            "Test NOMA : apprendre la cuisine italienne",
        ):
            created.append(value("chats", {"messages": [{"role": "user", "content": title}]})["id"])
        plan = value("organize", {})
        report["organization"] = {"groups": len(plan["groups"]), "count": plan["count"]}
        print("ORGANIZATION_OK", flush=True)
    finally:
        for chat_id in created:
            value("delete-chat", {"id": chat_id})
    with socket.socket() as test_socket:
        test_socket.bind(("127.0.0.1", 0))
        port = test_socket.getsockname()[1]
    value("developer", {"enabled": True, "port": port, "scope":"loopback"})
    key = value("developer", {"reveal": True})["key"]
    base = f"http://127.0.0.1:{port}/v1"

    def external(path, payload=None, token=key):
        req = urllib.request.Request(
            base + path,
            data=json.dumps(payload).encode() if payload is not None else None,
            headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"},
        )
        return urllib.request.urlopen(req, timeout=120)

    try:
        with external("/models") as response:
            report["api_models"] = len(json.load(response)["data"])
        try:
            external("/models", token="invalid")
        except urllib.error.HTTPError as error:
            report["api_unauthorized"] = error.code
        with external(
            "/chat/completions",
            {
                "model": "noma-instant",
                "messages": [
                    {
                        "role": "user",
                        "content": "Réponds uniquement par le texte NOMA_OK.",
                    }
                ],
                "max_tokens": 40,
            },
        ) as response:
            result = json.load(response)
        report["api_answer"] = result["choices"][0]["message"]["content"]
        report["api_usage"] = result["usage"]
        with external(
            "/chat/completions",
            {
                "model": "noma-instant",
                "messages": [{"role": "user", "content": "Dis bonjour en français."}],
                "max_tokens": 30,
                "stream": True,
            },
        ) as response:
            stream = response.read().decode()
        report["api_stream"] = "data: [DONE]" in stream and "chat.completion.chunk" in stream
        value("developer", {"rotate": True})
        try:
            external("/models")
        except urllib.error.HTTPError as error:
            report["api_revoked"] = error.code
        print("API_OK", flush=True)
    finally:
        value("developer", {"enabled": False})
    report["web"] = chat(
        {
            "mode": "comfort",
            "web": True,
            "max_tokens": 180,
            "messages": [
                {
                    "role": "user",
                    "content": "Qu’est-ce que llama.cpp ? Cherche des sources officielles.",
                }
            ],
        }
    )
    print("WEB_OK", flush=True)
    args.output.write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(
        json.dumps(
            {
                key: report[key]
                for key in (
                    "api_models",
                    "api_unauthorized",
                    "api_answer",
                    "api_stream",
                    "api_revoked",
                )
            },
            ensure_ascii=True,
        ),
        flush=True,
    )


if __name__ == "__main__":
    main()
