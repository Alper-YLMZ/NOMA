"""Import verified pure-Python sources from an explicitly selected local wheel."""

import base64
import csv
import hashlib
import io
import posixpath
import stat
import zipfile

from .studio import MAX_PROJECT, file_path, file_text


def wheel_sources(encoded):
    if not isinstance(encoded, str) or len(encoded) > 4_000_000:
        raise ValueError("Choisissez une petite roue Python locale (3 Mo maximum).")
    try:
        payload = base64.b64decode(encoded, validate=True)
        with zipfile.ZipFile(io.BytesIO(payload)) as archive:
            members = archive.infolist()
            if len(members) > 320 or sum(m.file_size for m in members) > 2 * MAX_PROJECT:
                raise ValueError("Archive trop volumineuse.")
            names = archive.namelist()
            if len(set(names)) != len(names):
                raise ValueError("Entrées dupliquées dans l’archive.")
            tags = [name for name in names if name.endswith(".dist-info/WHEEL")]
            if len(tags) != 1:
                raise ValueError("Métadonnées WHEEL manquantes.")
            metadata = archive.read(tags[0]).decode().splitlines()
            if "Tag: py3-none-any" not in metadata or "Root-Is-Purelib: true" not in metadata:
                raise ValueError("Seules les roues Python pur py3-none-any sont acceptées.")
            directory = posixpath.dirname(tags[0])
            record = archive.read(directory + "/RECORD").decode("utf-8")
            hashes = {
                name: (digest, size) for name, digest, size in csv.reader(io.StringIO(record))
            }
            changes = []
            for item in members:
                name = item.filename
                if item.is_dir() or name.startswith(directory + "/"):
                    continue
                path = file_path(name)
                if (
                    not path.endswith(".py")
                    or stat.S_ISLNK(item.external_attr >> 16)
                    or path in ("sitecustomize.py", "usercustomize.py")
                ):
                    raise ValueError(
                        "La dépendance contient des fichiers qui ne sont pas du code source Python pris en charge."
                    )
                data = archive.read(item)
                expected = "sha256=" + base64.urlsafe_b64encode(
                    hashlib.sha256(data).digest()
                ).decode().rstrip("=")
                if hashes.get(name) != (expected, str(len(data))):
                    raise ValueError("Empreinte RECORD incorrecte.")
                changes.append({"path": path, "content": file_text(data.decode("utf-8"))})
            if not changes:
                raise ValueError("Aucun module Python à importer.")
            return changes, hashlib.sha256(payload).hexdigest()
    except (zipfile.BadZipFile, KeyError, UnicodeError, RuntimeError, csv.Error) as error:
        raise ValueError("La roue Python est illisible ou incomplète.") from error
