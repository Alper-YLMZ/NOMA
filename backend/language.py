"""UI language shared by the Windows installer, native launcher and local service."""

import ctypes
import locale
import os
from pathlib import Path
import stat
import tempfile
import threading


LANGUAGES = ("system", "fr", "en")


def display_language():
    """Follow the user's Windows UI language, not their regional number format."""
    if os.name == "nt":
        try:
            lang_id = ctypes.windll.kernel32.GetUserDefaultUILanguage()
            # LANGID is a 10-bit primary language plus a 6-bit sublanguage.
            return "fr" if (lang_id & 0x3FF) == 0x0C else "en"
        except (AttributeError, OSError):
            pass
    try:
        tag = locale.getlocale()[0] or ""
    except (ValueError, TypeError):
        tag = ""
    return "fr" if tag.lower().replace("_", "-").split("-")[0] == "fr" else "en"


def _regular_file(path):
    info = path.lstat()
    return stat.S_ISREG(info.st_mode) and not (
        getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT
    )


def _read_choice(path):
    try:
        if _regular_file(path):
            with path.open("rb") as stream:
                choice = stream.read(7).decode("ascii")
                if choice in LANGUAGES:
                    return choice
    except (OSError, UnicodeError):
        pass
    return "system"


class Language:
    """Keep the live choice independent of onboarding and user profile storage."""

    def __init__(self, data):
        self._file = Path(data) / "ui-language.txt"
        self._lock = threading.Lock()
        self._choice = _read_choice(self._file)
        self.system = display_language()

    @property
    def choice(self):
        return self._choice

    @property
    def active(self):
        choice = self.choice
        return self.system if choice == "system" else choice

    def save(self, choice):
        if choice not in LANGUAGES:
            raise ValueError("Langue d’interface invalide.")
        with self._lock:
            try:
                if not _regular_file(self._file):
                    raise ValueError("Fichier de langue non valide.")
            except FileNotFoundError:
                pass
            # A failed write must preserve both the current UI and the next startup.
            pending = tempfile.NamedTemporaryFile(
                dir=self._file.parent, prefix=".ui-language-", delete=False
            )
            temp = Path(pending.name)
            try:
                with pending:
                    pending.write(choice.encode("ascii"))
                temp.replace(self._file)
            finally:
                temp.unlink(missing_ok=True)
            self._choice = choice
        return {"language": choice, "system_language": self.system}
