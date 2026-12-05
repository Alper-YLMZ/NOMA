"""Local compressed event journals. No prompt text, token text, API keys or hidden reasoning."""

import gzip
import json
from pathlib import Path
import queue
import re
import threading
import time
import uuid

ID = re.compile(r"^[0-9a-f]{32}$")


class Journal:
    def __init__(self, directory, metadata, enabled=True):
        self.id = uuid.uuid4().hex
        self.directory = Path(directory)
        self.enabled = enabled
        self.error = None
        self.dropped = 0
        self.events = 0
        self.queue = queue.Queue(maxsize=8192)
        self.path = self.directory / (self.id + ".jsonl.gz")
        self.started = time.monotonic()
        self.thread = None
        if enabled:
            try:
                self.directory.mkdir(parents=True, exist_ok=True)
                self.thread = threading.Thread(target=self._write, daemon=True)
                self.thread.start()
                self.record("start", schema="noma-generation-v1", generation_id=self.id, **metadata)
            except OSError as exc:
                self.error = type(exc).__name__

    def record(self, kind, **payload):
        if not self.enabled or self.error:
            return
        row = dict(
            event=kind, at=time.time(), elapsed=round(time.monotonic() - self.started, 4), **payload
        )
        try:
            self.queue.put_nowait(row)
        except queue.Full:
            self.dropped += 1

    def _write(self):
        try:
            with gzip.open(
                str(self.path) + ".part", "wt", encoding="utf-8", compresslevel=3
            ) as stream:
                flushed = time.monotonic()
                while True:
                    row = self.queue.get()
                    if row is None:
                        break
                    stream.write(json.dumps(row, ensure_ascii=False) + "\n")
                    self.events += 1
                    if time.monotonic() - flushed >= 1:
                        stream.flush()
                        flushed = time.monotonic()
                stream.flush()
            Path(str(self.path) + ".part").replace(self.path)
        except (OSError, ValueError) as exc:
            self.error = type(exc).__name__

    def finish(self, summary):
        self.record("end", summary=summary, dropped_events=self.dropped)
        if self.thread and self.thread.is_alive():
            deadline = time.monotonic() + 5
            while self.thread.is_alive() and time.monotonic() < deadline:
                try:
                    self.queue.put(None, timeout=0.2)
                    break
                except queue.Full:
                    pass
            self.thread.join(timeout=max(0, deadline - time.monotonic()))
            if self.thread.is_alive():
                self.error = self.error or "WriterTimeout"
        return dict(
            enabled=self.enabled,
            available=self.path.is_file(),
            dropped_events=self.dropped,
            error=self.error,
            events=self.events,
            complete=not self.error
            and not self.dropped
            and not (self.thread and self.thread.is_alive()),
        )


def prune(directory, days, active=None, maximum=512 * 1024**2):
    """Only our completed UUID-named files. Never remove an active .part file."""
    root = Path(directory)
    files = sorted(
        (
            p
            for p in root.glob("*.jsonl.gz")
            if ID.fullmatch(p.name.split(".")[0]) and p.name.split(".")[0] != active
        ),
        key=lambda p: p.stat().st_mtime,
    )
    total = sum(p.stat().st_size for p in files)
    for path in files:
        if path.stat().st_mtime < time.time() - days * 86400 or total > maximum:
            size = path.stat().st_size
            path.unlink()
            total -= size
