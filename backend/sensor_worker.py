"""One owned, unprivileged AMD probe with bounded IPC and restart backoff."""

import json
from pathlib import Path
import queue
import subprocess
import sys
import threading
import time


class SensorWorker:
    def __init__(self):
        self.process = None
        self.responses = queue.Queue(maxsize=2)
        self.retry_after = 0
        self.lock = threading.RLock()

    def read(self):
        with self.lock:
            return self._read()

    def _read(self):
        if time.monotonic() < self.retry_after:
            return {"driver_status": {"Sonde graphique": "Sonde temporairement indisponible"}}
        try:
            if self.process is None or self.process.poll() is not None:
                self.close()
                self.responses = queue.Queue(maxsize=2)
                self.process = subprocess.Popen(
                    [
                        str(Path(sys.executable).with_name("python.exe")),
                        str(Path(__file__).with_name("sensor_probe.py")),
                        "--serve",
                    ],
                    stdin=subprocess.PIPE,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.DEVNULL,
                    text=True,
                    encoding="utf-8",
                    bufsize=1,
                    creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
                )
                process, responses = self.process, self.responses

                def collect():
                    try:
                        for line in process.stdout:
                            if len(line) <= 65536:
                                try:
                                    responses.put_nowait(json.loads(line))
                                except (ValueError, queue.Full):
                                    pass
                    except (OSError, ValueError):
                        pass

                threading.Thread(target=collect, daemon=True).start()
            self.process.stdin.write("sample\n")
            self.process.stdin.flush()
            return self.responses.get(timeout=3)
        except (OSError, ValueError, queue.Empty):
            self.close()
            self.retry_after = time.monotonic() + 60
            return {"driver_status": {"Sonde graphique": "Sonde temporairement indisponible"}}

    def close(self):
        with self.lock:
            self._close()

    def _close(self):
        process, self.process = self.process, None
        if process:
            if process.poll() is None:
                process.kill()
            try:
                process.wait(timeout=2)
            except subprocess.TimeoutExpired:
                pass
            for stream in (process.stdin, process.stdout):
                if stream:
                    stream.close()
