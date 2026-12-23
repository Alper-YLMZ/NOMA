"""Monotonic protocol progress, independent of the current file's byte counter."""

import time


class CalibrationProgress:
    def __init__(self, total):
        self.total = max(1, total)
        self.index = 0
        self.completed = 0.0
        self.label = ""
        self.transfer = None

    def begin(self, label, *, index=None):
        self.index = self.index + 1 if index is None else index
        self.label = label
        self.transfer = None

    def status(self, percentage=0):
        fraction = min(1.0, max(0.0, percentage / 100))
        self.completed = max(self.completed, (self.index - 1 + fraction) / self.total)
        return {
            "overall": round(min(99.9, self.completed * 100), 1),
            "step": self.index,
            "steps": self.total,
            "step_label": self.label,
        }

    def remaining(self, name, done, total):
        now = time.monotonic()
        if not self.transfer or self.transfer[0] != name or done < self.transfer[1]:
            self.transfer = (name, done, now)
            return None
        _, offset, started = self.transfer
        elapsed = now - started
        if elapsed < 2 or done <= offset or done >= total:
            return None
        return max(1, round((total - done) * elapsed / (done - offset)))
