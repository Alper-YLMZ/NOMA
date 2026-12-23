"""Pinned, resumable downloads. No shell scripts or third-party installers."""

import hashlib
import http.client
import os
from pathlib import Path
import shutil
import stat
import urllib.error
import urllib.request
import zipfile


class Cancelled(Exception):
    pass


def sha256(path, cancel=None):
    digest = hashlib.sha256()
    with open(path, "rb") as stream:
        for block in iter(lambda: stream.read(4 * 1024 * 1024), b""):
            if cancel is not None and cancel.is_set():
                raise Cancelled("Vérification interrompue.")
            digest.update(block)
    return digest.hexdigest()


def _partial_size(path, descriptor=None):
    """Refuse redirects and shared files before appending, truncating or installing a partial."""
    info = path.lstat() if descriptor is None else os.fstat(descriptor)
    if (not stat.S_ISREG(info.st_mode) or info.st_nlink != 1
            or getattr(info, "st_file_attributes", 0) & 0x400):
        raise ValueError("Le fichier de reprise n’est pas un fichier local indépendant.")
    return info.st_size


def _offset(path):
    try:
        return _partial_size(path)
    except FileNotFoundError:
        return 0


def download(spec, destination, progress, cancel):
    destination = Path(destination)
    destination.parent.mkdir(parents=True, exist_ok=True)
    if (
        destination.exists()
        and destination.stat().st_size == spec["size"]
        and sha256(destination, cancel) == spec["sha256"]
    ):
        return destination
    partial = destination.with_suffix(destination.suffix + ".part")
    offset = _offset(partial)
    if offset > spec["size"]:
        partial.unlink()
        offset = 0
    if shutil.disk_usage(destination.parent).free < spec["size"] - offset + 512 * 1024**2:
        raise ValueError("Espace disque insuffisant. Libérez de la place puis réessayez.")
    for attempt in range(3):
        if offset == spec["size"]:
            break
        if cancel.is_set():
            raise Cancelled("Téléchargement interrompu.")
        try:
            _transfer(spec, partial, offset, progress, cancel)
        except urllib.error.HTTPError as error:
            if error.code not in (408, 429, 500, 502, 503, 504) or attempt == 2:
                raise
        except (urllib.error.URLError, ConnectionError, TimeoutError, http.client.IncompleteRead):
            if attempt == 2:
                raise
        offset = _offset(partial)
        if offset < spec["size"] and attempt < 2:
            progress(offset, spec["size"], "Connexion interrompue. Reprise du téléchargement…")
            if cancel.wait(2**attempt):
                raise Cancelled("Téléchargement interrompu.")
    if cancel.is_set():
        raise Cancelled("Téléchargement interrompu.")
    if offset != spec["size"] or _offset(partial) != spec["size"]:
        raise ValueError("Téléchargement incomplet. Réessayez pour le reprendre.")
    progress(spec["size"], spec["size"], "Vérification de l’empreinte SHA-256…")
    if sha256(partial, cancel) != spec["sha256"]:
        partial.unlink(missing_ok=True)
        raise ValueError("Empreinte invalide : le fichier a été écarté. Réessayez.")
    if cancel.is_set():
        raise Cancelled("Vérification interrompue.")
    if _partial_size(partial) != spec["size"]:
        raise ValueError("Le fichier a changé durant la vérification.")
    os.replace(partial, destination)
    return destination


def _transfer(spec, partial, offset, progress, cancel):
    headers = {"User-Agent": "NOMA/0.8 (local open-source assistant)"}
    if offset:
        headers["Range"] = f"bytes={offset}-"
    request = urllib.request.Request(spec["url"], headers=headers)
    with urllib.request.urlopen(request, timeout=30) as response:
        if offset and response.status != 206:
            offset = 0
        if response.status == 206 and not response.headers.get("Content-Range", "").startswith(
            f"bytes {offset}-"
        ):
            raise ValueError("Reprise du téléchargement refusée : plage invalide.")
        # Opening with "wb" directly would truncate before checking the actual file handle.
        flags = os.O_WRONLY | os.O_CREAT | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_BINARY", 0)
        _offset(partial)
        with os.fdopen(os.open(partial, flags, 0o600), "wb") as stream:
            size = _partial_size(partial, stream.fileno())
            if offset and offset != size:
                raise ValueError("Le téléchargement partiel a changé. Relancez la reprise.")
            if not offset:
                stream.truncate(0)
            stream.seek(offset)
            while True:
                if cancel.is_set():
                    raise Cancelled("Téléchargement interrompu. Il pourra reprendre plus tard.")
                block = response.read(1024 * 1024)
                if not block:
                    break
                if offset + len(block) > spec["size"]:
                    raise ValueError("La taille du téléchargement ne correspond pas au catalogue.")
                stream.write(block)
                offset += len(block)
                progress(offset, spec["size"])


def extract_runtime(archive, target, require_server=True):
    target = Path(target).resolve()
    target.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(archive) as source:
        if sum(x.file_size for x in source.infolist()) > 2 * 1024**3:
            raise ValueError("Archive du moteur trop volumineuse.")
        for member in source.infolist():
            path = (target / member.filename).resolve()
            if not path.is_relative_to(target):
                raise ValueError("Chemin interdit dans l’archive du moteur.")
        source.extractall(target)
    if not require_server:
        return None
    candidates = list(target.rglob("llama-server.exe"))
    if len(candidates) != 1:
        raise ValueError("Le moteur téléchargé ne contient pas llama-server.exe.")
    return candidates[0]
