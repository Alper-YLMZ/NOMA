"""Cache successful digest checks for unchanged files during the process lifetime."""

import hashlib
from pathlib import Path

from .downloads import Cancelled


class IntegrityChecks:
    def __init__(self):
        self.checked = {}

    def matches(self, path, digest, cancel):
        path = Path(path)
        try:
            before = path.stat()
        except FileNotFoundError:
            return False
        stamp = (before.st_size, before.st_mtime_ns, before.st_ctime_ns, before.st_ino, digest)
        if self.checked.get(path) == stamp:
            return True
        calculated = hashlib.sha256()
        with path.open("rb") as stream:
            for chunk in iter(lambda: stream.read(4 * 1024**2), b""):
                if cancel.is_set():
                    raise Cancelled("Vérification interrompue.")
                calculated.update(chunk)
        after = path.stat()
        if (
            calculated.hexdigest() != digest
            or (after.st_size, after.st_mtime_ns, after.st_ctime_ns, after.st_ino) != stamp[:4]
        ):
            return False
        self.checked[path] = stamp
        return True

    def runtime(self, folder, files, cancel):
        root = folder.resolve()
        allowed = {name.casefold() for name in files}
        for path in folder.rglob("*.dll"):
            if path.relative_to(folder).as_posix().casefold() not in allowed:
                raise ValueError(
                    "Bibliothèque imprévue dans le dossier du moteur. Vérifiez ce dossier avant utilisation."
                )
        for name, digest in files.items():
            path = (root / name).resolve()
            if not path.is_relative_to(root) or not self.matches(path, digest, cancel):
                return False
        return True
