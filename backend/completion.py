"""Structural completion checks; no arbitrary answer-length ceiling."""

from collections import deque
import hashlib
import re


def open_code_fence(text):
    opening = None
    for line in text.splitlines():
        match = re.match(r"^\s{0,3}(`{3,}|~{3,})(.*)$", line)
        if not match:
            continue
        marker, suffix = match.groups()
        if opening is None:
            opening = marker
        elif marker[0] == opening[0] and len(marker) >= len(opening) and not suffix.strip():
            opening = None
    return opening is not None


class ContinuationGuard:
    def __init__(self):
        self.recent = deque(maxlen=4)

    def repeated(self, segment):
        # Compare whole segments, not common short code lines or prose phrases.
        text = segment.strip()
        if len(text) < 80:
            return False
        digest = hashlib.sha256(text.encode()).digest()
        repeated = digest in self.recent
        self.recent.append(digest)
        return repeated
