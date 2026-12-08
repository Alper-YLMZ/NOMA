"""NOMA entry point, runnable from source or as a portable Windows executable."""

import argparse
import ctypes
import json
import logging
from logging.handlers import RotatingFileHandler
import os
from pathlib import Path
import subprocess
import sys
import threading
import webbrowser

from backend.service import Service
from backend.server import LocalServer


def open_app(url):
    for folder in (os.environ.get("PROGRAMFILES(X86)", ""), os.environ.get("PROGRAMFILES", "")):
        edge = Path(folder) / "Microsoft" / "Edge" / "Application" / "msedge.exe"
        if edge.is_file():
            subprocess.Popen(
                [str(edge), f"--app={url}", "--window-size=1440,1000"],
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            )
            return
    webbrowser.open(url)


def main():
    parser = argparse.ArgumentParser(description="NOMA — Neural Orchestration, Machine Adaptation")
    parser.add_argument("--data-dir", type=Path)
    parser.add_argument("--port", type=int, default=0)
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()
    resources = Path(getattr(sys, "_MEIPASS", Path(__file__).parent))
    executable_dir = (
        Path(sys.executable).parent if getattr(sys, "frozen", False) else Path(__file__).parent
    )
    # llama.cpp runs from its own runtime folder, so model paths must be absolute.
    data = (args.data_dir or executable_dir / "data").resolve()
    data.mkdir(parents=True, exist_ok=True)
    # One instance per data directory. Windows releases the file lock after crashes.
    lock = open(data / "instance.lock", "a+b")
    if lock.tell() == 0:
        lock.write(b"0")
        lock.flush()
    lock.seek(0)
    if os.name == "nt":
        import msvcrt

        try:
            msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError:
            info = data / "session.json"
            if info.exists() and not args.no_browser:
                open_app(json.loads(info.read_text())["url"])
            return
    logging.basicConfig(
        level=logging.INFO,
        handlers=[
            RotatingFileHandler(
                data / "noma.log", maxBytes=2 * 1024**2, backupCount=2, encoding="utf-8"
            )
        ],
    )
    service = Service(data, resources)
    server = LocalServer(("127.0.0.1", args.port), service, resources / "dist" / "client")
    url = f"http://127.0.0.1:{server.server_port}/"
    (data / "session.json").write_text(json.dumps({"url": url, "pid": os.getpid()}))
    if sys.stdout:
        print(f"NOMA_READY {url}", flush=True)
    if not args.no_browser:
        threading.Timer(0.5, open_app, args=(url,)).start()
    try:
        server.serve_forever(poll_interval=0.3)
    except KeyboardInterrupt:
        pass
    finally:
        service.close()
        server.server_close()
        (data / "session.json").unlink(missing_ok=True)
        lock.close()


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        logging.exception("NOMA failed to start")
        if os.name == "nt" and getattr(sys, "frozen", False):
            ctypes.windll.user32.MessageBoxW(
                None, f"NOMA n’a pas pu démarrer.\n\n{exc}", "NOMA", 0x10
            )
        else:
            raise
