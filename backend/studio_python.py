"""Run one isolated guest at a time, with a bounded lifetime, output and workspace."""

from collections import deque
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import time

from .process_guard import ProcessGuard
from .studio import file_path, file_text


class PythonTerminal:
    def __init__(self):
        self.lock = threading.RLock()
        self.jobs = {}
        self.guard = ProcessGuard()

    def start(self, key, operation, files, argv, completed):
        with self.lock:
            if any(row["outcome"] is None for row in self.jobs.values()):
                raise ValueError("Un interpréteur Studio est déjà en cours.")
            directory = tempfile.TemporaryDirectory(prefix="noma-studio-")
            process = None
            try:
                for name, content in files.items():
                    path = Path(directory.name) / file_path(name)
                    path.parent.mkdir(parents=True, exist_ok=True)
                    path.write_text(file_text(content), encoding="utf-8")
                interpreter = Path(sys.executable)
                if interpreter.name.lower() == "pythonw.exe":
                    interpreter = interpreter.with_name("python.exe")
                worker = Path(__file__).with_name("wasi_worker.py")
                process = subprocess.Popen(
                    [str(interpreter), "-I", "-B", str(worker)],
                    stdin=subprocess.PIPE,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.STDOUT,
                    cwd=worker.parent,
                    creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
                )
                self.guard.assign(process)
                process.stdin.write(
                    json.dumps({"workspace": directory.name, "argv": argv}).encode()
                )
                process.stdin.close()
            except Exception:
                if process:
                    process.kill()
                    process.wait()
                directory.cleanup()
                raise
            self.jobs = {k: v for k, v in self.jobs.items() if time.monotonic() - v["start"] < 120}
            row = self.jobs[operation] = {
                "key": key,
                "process": process,
                "start": time.monotonic(),
                "outcome": None,
                "lines": deque(maxlen=150),
                "stopping": False,
                "count": 0,
            }
            threading.Thread(
                target=self._collect, args=(row, directory, completed), daemon=True
            ).start()

    def _collect(self, row, directory, completed):
        process = row["process"]

        def expire():
            with self.lock:
                if process.poll() is None:
                    row["lines"].append("Temps de calcul atteint.")
                    row["count"] += 1
                    row["stopping"] = True
                    process.kill()

        timer = threading.Timer(45, expire)
        timer.daemon = True
        timer.start()
        outcome = "Erreur"
        try:
            for raw in iter(lambda: process.stdout.readline(2048), b""):
                with self.lock:
                    row["count"] += 1
                    row["lines"].append(raw.decode("utf-8", "replace").rstrip())
            code = process.wait()
            outcome = "Arrêté" if row["stopping"] else "Terminé" if code == 0 else "Erreur"
        finally:
            timer.cancel()
            process.stdout.close()
            try:
                directory.cleanup()
                completed(outcome, "\n".join(row["lines"])[-4000:])
            finally:
                with self.lock:
                    row["outcome"] = outcome

    def poll(self, key, operation):
        with self.lock:
            row = self.jobs.get(operation)
            if not row or row["key"] != key:
                raise ValueError("Exécution introuvable.")
            return {
                "outcome": row["outcome"],
                "lines": list(row["lines"]),
                "first": row["count"] - len(row["lines"]),
            }

    def stop(self, key=None, operation=None):
        with self.lock:
            for token, row in self.jobs.items():
                if (
                    key is not None
                    and row["key"] != key
                    or operation is not None
                    and token != operation
                ):
                    continue
                if row["process"].poll() is None:
                    row["stopping"] = True
                    row["process"].kill()

    def close(self):
        self.stop()
        self.guard.close()
