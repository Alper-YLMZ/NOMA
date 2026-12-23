"""Start the real installed launcher and exercise its loopback UI with disposable data."""

import http.cookiejar
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import urllib.request
from urllib.parse import urlparse

from backend.process_guard import ProcessGuard


def check_pillow(launcher):
    # Exercise the installed Python, including after an in-place migration.
    python = launcher.parent / "runtime" / "python.exe"
    code = """
import base64, io, importlib.util
from PIL import Image, ImageChops, ImageOps
from backend.vision import normalize_image
for module in ("PIL.ImageMath", "PIL._imagingmath"):
    if importlib.util.find_spec(module) is not None:
        raise RuntimeError("Unexpected installed module " + module)
for codec in ("JPEG", "PNG", "WEBP"):
    stream = io.BytesIO()
    Image.new("RGB", (8, 8), "blue").save(stream, format=codec)
    encoded = base64.b64encode(stream.getvalue()).decode()
    data = normalize_image("data:image/" + codec.lower() + ";base64," + encoded)
    if not data.startswith("data:image/jpeg;base64,"):
        raise RuntimeError("Image conversion failed")
"""
    subprocess.run([str(python), "-c", code], check=True, timeout=30)


def main():
    launcher = Path(sys.argv[1]).resolve(strict=True)
    check_pillow(launcher)
    guard = ProcessGuard()
    with tempfile.TemporaryDirectory(prefix="noma-launch-check-") as directory:
        profile = Path(directory)
        session = profile / "session.json"
        process = subprocess.Popen([str(launcher), "--no-browser", "--data-dir", str(profile)])
        try:
            guard.assign(process)
            for _ in range(160):
                if session.exists() and session.stat().st_size:
                    break
                if process.poll() is not None:
                    raise RuntimeError("The installed launcher exited before startup.")
                time.sleep(0.25)
            url = json.loads(session.read_text())["url"]
            assert urlparse(url).hostname == "127.0.0.1"
            client = urllib.request.build_opener(
                urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar())
            )
            assert b'id="root"' in client.open(url, timeout=10).read()
            headers = {"X-Noma-Client": "1", "Content-Type": "application/json"}
            status = json.load(
                client.open(urllib.request.Request(url + "api/status", headers=headers), timeout=10)
            )
            assert Path(status["data_directory"]).resolve() == profile.resolve()
            assert status["profile"] is None and not status["preferences"].get("onboarded")
            client.open(
                urllib.request.Request(url + "api/quit", data=b"{}", headers=headers), timeout=10
            ).close()
            assert process.wait(timeout=20) == 0 and not session.exists()
        finally:
            guard.close()
            if process.poll() is None:
                process.kill()
                process.wait()
    from backend.studio_python import PythonTerminal

    terminal = PythonTerminal()
    try:
        terminal.start(
            "fixture", "run", {"power.py": "print(6 * 3)"}, ["/work/power.py"], lambda *_: None
        )
        deadline = time.monotonic() + 55
        while time.monotonic() < deadline:
            result = terminal.poll("fixture", "run")
            if result["outcome"]:
                break
            time.sleep(0.15)
        assert result["outcome"] == "Terminé" and "18" in result["lines"], result
    finally:
        terminal.close()
    print(
        "Installed launcher, first-run profile, UI authentication, shutdown and packaged CPython/WASI passed."
    )


if __name__ == "__main__":
    main()
