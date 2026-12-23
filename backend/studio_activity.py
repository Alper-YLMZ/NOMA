"""Per-run Studio cancellation. A stale browser cannot cancel the next generation."""

from contextlib import contextmanager
import threading
import time
import uuid

from .downloads import Cancelled


class StudioActivity:
    def __init__(self):
        self.lock = threading.RLock()
        self.owner = None
        self.engine_cancel = None
        self.info = None

    @contextmanager
    def track(self, workspace, phase):
        with self.lock:
            if self.info:
                raise ValueError("Un travail Studio est déjà en cours.")
            self.owner = threading.get_ident()
            self.info = dict(id=uuid.uuid4().hex, workspace=workspace, phase=phase, step=0,
                             total=None, characters=0, started=time.time(), stopping=False, files=[])
        try:
            yield self
        finally:
            with self.lock:
                self.owner = self.engine_cancel = self.info = None

    def snapshot(self, key):
        with self.lock:
            if self.info and self.info["workspace"] == key:
                return dict(self.info)
        return None

    def update(self, **fields):
        with self.lock:
            if self.owner == threading.get_ident():
                if self.info["stopping"]:
                    raise Cancelled("Tâche Studio arrêtée. Seule la copie de travail validée est utilisée.")
                self.info.update(fields)

    def bind(self, event):
        # Called while the engine lock is held, after resetting the inference cancel flag.
        with self.lock:
            if self.owner == threading.get_ident():
                self.engine_cancel = event
                if event is not None and self.info["stopping"]:
                    event.set()
                    self.update()

    def cancel(self, key, run, *, revoke=False):
        with self.lock:
            if not self.info or self.info["workspace"] != key or (not revoke and self.info["id"] != run):
                return False
            self.info["stopping"] = True
            if self.engine_cancel:
                self.engine_cancel.set()
            return True

    def complete(self, callback):
        # Close the publication race between the last token and a simultaneous cancel.
        with self.lock:
            self.update()
            result = callback()
            self.info["committed"] = True
            return result
