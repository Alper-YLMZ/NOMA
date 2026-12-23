"""Small, project-scoped preview data. Never open a guest database with host SQLite."""

import base64
import csv
import hashlib
import io
import json
import re
import threading

from .studio import file_path

LIMIT = 512 * 1024
DB_LIMIT = 1024 * 1024


def checked_data(kind, obj):
    if not isinstance(obj, dict):
        raise ValueError("État invalide.")
    if kind == "storage":
        if len(obj) > 1024 or any(
            not isinstance(k, str) or len(k) > 240 or not isinstance(v, str) for k, v in obj.items()
        ):
            raise ValueError("Seules les paires de chaînes sont acceptées.")
    elif kind == "sqlite":
        if len(obj) > 6:
            raise ValueError("Six bases locales au maximum.")
        size = 0
        for key, value in obj.items():
            if (not re.fullmatch(r"[\w-]+(?:\.[\w-]+)*\.(?:sqlite3?|db)", key)
                    or len(key) > 100 or not isinstance(value, str) or len(value) > DB_LIMIT * 2):
                raise ValueError("Base locale invalide.")
            data = base64.b64decode(value, validate=True)
            size += len(data)
            if size > DB_LIMIT or not data.startswith(b"SQLite format 3\0"):
                raise ValueError("Les bases de l’aperçu sont limitées à 1 Mio.")
    else:
        raise ValueError("Format indisponible.")
    encoded = json.dumps(obj, ensure_ascii=False, separators=(",", ":"), sort_keys=True).encode()
    if len(encoded) > (LIMIT if kind == "storage" else DB_LIMIT * 2):
        raise ValueError("Espace de l’aperçu saturé.")
    return encoded


def safe_export(name, data):
    """Offer text exports only. The parent still requires a genuine user click."""
    if not isinstance(name, str) or not re.fullmatch(r"[\w-][\w -]{0,80}\.(csv|json)", name, re.I):
        raise ValueError("Nom d’export invalide.")
    if not isinstance(data, str) or len(data.encode()) > LIMIT or "\0" in data:
        raise ValueError("Export invalide ou trop volumineux.")
    if name.lower().endswith(".json"):
        json.loads(data)
        return data
    text = data.removeprefix("\ufeff")
    if not text.strip():
        raise ValueError("Le CSV est vide.")
    first = text.splitlines()[0]
    delim = ";" if first.count(";") > first.count(",") else ","
    rows = csv.reader(io.StringIO(text, newline=""), delimiter=delim, strict=True)
    out = io.StringIO(newline="")
    writer = csv.writer(out, delimiter=delim, lineterminator="\r\n", quoting=csv.QUOTE_ALL)
    for row in rows:
        def escape(value):
            if (value.lstrip().startswith(("=", "+", "-", "@", "＝", "＋", "－", "＠"))
                    and not re.fullmatch(r"[+-]?\d+(?:[.,]\d+)?", value)):
                return "'" + value
            return value
        writer.writerow([escape(cell) for cell in row])
    return ("\ufeff" if data.startswith("\ufeff") else "") + out.getvalue()


class PreviewState:
    def __init__(self, studio, key, revision, entry):
        self.studio = studio
        self.key = key
        self.revision = revision
        self.entry = file_path(entry)
        self.closed = False
        self.lock = threading.Lock()
        with studio.db() as db:
            db.execute("CREATE TABLE IF NOT EXISTS studio_preview_state ("
                       "workspace TEXT, entry TEXT, kind TEXT, payload BLOB NOT NULL, "
                       "PRIMARY KEY (workspace, entry, kind))")

    def _check(self, db):
        row = self.studio.row(db, self.key)
        if self.closed or row["access"] == "read" or row["revision"] != self.revision:
            raise ValueError("Cet aperçu n’est plus autorisé. Relancez-le sur la révision actuelle.")

    def _load(self, db, kind):
        row = db.execute("SELECT payload FROM studio_preview_state WHERE workspace=? AND entry=? AND kind=?",
                         (self.key, self.entry, kind)).fetchone()
        return row[0] if row else b"{}"

    def read(self, kind):
        with self.lock, self.studio.db() as db:
            self._check(db)
            content = self._load(db, kind)
            values = json.loads(content)
            checked_data(kind, values)
            return values, hashlib.sha256(content).hexdigest()

    def save(self, kind, obj, previous):
        content = checked_data(kind, obj)
        with self.lock, self.studio.db() as db:
            db.execute("BEGIN IMMEDIATE")
            self._check(db)
            old = self._load(db, kind)
            if previous != hashlib.sha256(old).hexdigest():
                raise ValueError("Les données ont changé dans un autre onglet. Rechargez l’aperçu.")
            if old != content:
                db.execute("INSERT OR REPLACE INTO studio_preview_state VALUES (?, ?, ?, ?)",
                           (self.key, self.entry, kind, content))
        return hashlib.sha256(content).hexdigest()

    def close(self):
        with self.lock:
            self.closed = True
