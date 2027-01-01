"""SQLite persistence; conversations never leave this computer."""

import json
import sqlite3
import time
import uuid
from contextlib import contextmanager


class Storage:
    def __init__(self, path):
        self.path = str(path)
        with self.connect() as db:
            db.execute(
                "CREATE TABLE IF NOT EXISTS chats (id TEXT PRIMARY KEY, title TEXT NOT NULL, messages TEXT NOT NULL, updated REAL NOT NULL)"
            )
            db.execute(
                "CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)"
            )
            columns = {row[1] for row in db.execute("PRAGMA table_info(chats)")}
            for name, definition in (
                ("folder", "TEXT"),
                ("pinned", "INTEGER NOT NULL DEFAULT 0"),
                ("title_source", "TEXT NOT NULL DEFAULT 'temporary'"),
                ("folder_source", "TEXT NOT NULL DEFAULT 'manual'"),
            ):
                if name not in columns:
                    db.execute(f"ALTER TABLE chats ADD COLUMN {name} {definition}")
            db.execute(
                "CREATE TABLE IF NOT EXISTS folders (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE)"
            )
            db.execute(
                "CREATE TABLE IF NOT EXISTS benchmarks (id TEXT PRIMARY KEY, at REAL NOT NULL, payload TEXT NOT NULL)"
            )
            db.execute("CREATE INDEX IF NOT EXISTS benchmark_device ON benchmarks(json_extract(payload,'$.fingerprint'), at DESC)")
            db.execute("CREATE TABLE IF NOT EXISTS benchmark_index(id TEXT PRIMARY KEY, device TEXT NOT NULL, at REAL NOT NULL, summary TEXT NOT NULL)")
            db.execute("CREATE INDEX IF NOT EXISTS benchmark_recent ON benchmark_index(device,at DESC)")
            db.execute("""INSERT OR IGNORE INTO benchmark_index
                SELECT id,coalesce(json_extract(payload,'$.fingerprint'),''),at,
                json_remove(payload,'$.cases','$.resources.samples','$.hardware','$.fingerprint') FROM benchmarks
                WHERE id NOT IN (SELECT id FROM benchmark_index)""")
            db.execute(
                "CREATE TABLE IF NOT EXISTS generations (id TEXT PRIMARY KEY, created REAL NOT NULL, payload TEXT NOT NULL)"
            )

    def save_generation(self, record):
        with self.connect() as db:
            db.execute(
                "INSERT OR REPLACE INTO generations VALUES (?,?,?)",
                (record["id"], record["created"], json.dumps(record, ensure_ascii=False)),
            )

    def generations(self):
        with self.connect() as db:
            return [
                json.loads(row["payload"])
                for row in db.execute(
                    "SELECT payload FROM generations ORDER BY created DESC LIMIT 100"
                )
            ]

    def generation(self, key):
        with self.connect() as db:
            row = db.execute("SELECT payload FROM generations WHERE id=?", (key,)).fetchone()
        return json.loads(row["payload"]) if row else None

    def add_benchmark(self, record):
        with self.connect() as db:
            db.execute(
                "INSERT INTO benchmarks VALUES (?,?,?)",
                (record["id"], record["at"], json.dumps(record, ensure_ascii=False)),
            )
            db.execute("""INSERT INTO benchmark_index SELECT id,coalesce(json_extract(payload,'$.fingerprint'),''),at,
                json_remove(payload,'$.cases','$.resources.samples','$.hardware','$.fingerprint') FROM benchmarks WHERE id=?""",
                (record["id"],))

    def benchmarks(self, fingerprint=None, limit=100):
        with self.connect() as db:
            if fingerprint is None:
                rows = db.execute("SELECT payload FROM benchmarks ORDER BY at DESC LIMIT ?", (min(limit, 500),))
            else:
                rows = db.execute("SELECT payload FROM benchmarks WHERE json_extract(payload,'$.fingerprint')=? ORDER BY at DESC LIMIT ?", (fingerprint, min(limit, 500)))
            return [json.loads(row[0]) for row in rows]

    def benchmark_summaries(self, fingerprint, limit=100):
        with self.connect() as db:
            rows = db.execute("""SELECT summary FROM benchmark_index
                WHERE device=? ORDER BY at DESC LIMIT ?""",
                (fingerprint, min(limit, 500)))
            return [json.loads(row[0]) for row in rows]

    def benchmark(self, key, fingerprint):
        with self.connect() as db:
            row = db.execute("SELECT payload FROM benchmarks WHERE id=? AND json_extract(payload,'$.fingerprint')=?", (key,fingerprint)).fetchone()
            return json.loads(row[0]) if row else None

    @contextmanager
    def connect(self):
        db = sqlite3.connect(self.path, timeout=10)
        db.row_factory = sqlite3.Row
        try:
            with db:
                yield db
        finally:
            db.close()

    def get(self, key, default=None):
        with self.connect() as db:
            row = db.execute("SELECT value FROM settings WHERE key=?", (key,)).fetchone()
        return json.loads(row["value"]) if row else default

    def set(self, key, value):
        with self.connect() as db:
            db.execute(
                "INSERT OR REPLACE INTO settings VALUES (?,?)",
                (key, json.dumps(value, ensure_ascii=False)),
            )

    def chats(self):
        with self.connect() as db:
            return [
                dict(row)
                for row in db.execute(
                    "SELECT id,title,updated,folder,pinned,title_source,folder_source FROM chats ORDER BY pinned DESC,updated DESC LIMIT 200"
                )
            ]

    def chat(self, chat_id):
        with self.connect() as db:
            row = db.execute("SELECT * FROM chats WHERE id=?", (chat_id,)).fetchone()
        return (
            dict(id=row["id"], title=row["title"], messages=json.loads(row["messages"]),
                 title_source=row["title_source"], folder_source=row["folder_source"])
            if row
            else None
        )

    def save_chat(self, data, *, language="fr"):
        chat_id = str(data.get("id") or uuid.uuid4())
        messages = data.get("messages", [])
        if not isinstance(messages, list) or len(messages) > 400:
            raise ValueError("Cette conversation est trop longue. Ouvrez une nouvelle discussion.")
        for item in messages:
            if item.get("role") not in ("user", "assistant") or not isinstance(
                item.get("content"), str
            ):
                raise ValueError("Message invalide.")
            if item["role"] == "user" and len(item["content"]) > 50000:
                raise ValueError("Un message dépasse la taille autorisée.")
            if item.get("images"):
                from .vision import normalize_image

                if (
                    item["role"] != "user"
                    or not isinstance(item["images"], list)
                    or len(item["images"]) > 1
                ):
                    raise ValueError("Une image au maximum par message utilisateur.")
                item["images"] = [normalize_image(item["images"][0])]
        title = "New chat" if language == "en" else "Nouvelle discussion"
        with self.connect() as db:
            db.execute(
                "INSERT INTO chats (id,title,messages,updated) VALUES (?,?,?,?) "
                "ON CONFLICT(id) DO UPDATE SET messages=excluded.messages, updated=excluded.updated",
                (chat_id, title, json.dumps(messages, ensure_ascii=False), time.time()),
            )
        return dict(id=chat_id, title=title)

    def delete_chat(self, chat_id):
        with self.connect() as db:
            db.execute("DELETE FROM chats WHERE id=?", (chat_id,))

    def folders(self):
        with self.connect() as db:
            return [
                dict(row)
                for row in db.execute("SELECT id,name FROM folders ORDER BY name COLLATE NOCASE")
            ]

    def edit_chat(self, chat_id, changes):
        allowed = {key: changes[key] for key in ("title", "pinned", "folder") if key in changes}
        if "title" in allowed:
            if not isinstance(allowed["title"], str) or not allowed["title"].strip():
                raise ValueError("Donnez un nom à la discussion.")
            allowed["title"] = allowed["title"].strip()[:100]
        if "pinned" in allowed:
            allowed["pinned"] = int(bool(allowed["pinned"]))
        if not allowed:
            raise ValueError("Aucune modification demandée.")
        with self.connect() as db:
            if (
                allowed.get("folder")
                and not db.execute(
                    "SELECT 1 FROM folders WHERE id=?", (allowed["folder"],)
                ).fetchone()
            ):
                raise ValueError("Dossier introuvable.")
            sql = ",".join(f"{key}=?" for key in allowed)
            cursor = db.execute(f"UPDATE chats SET {sql} WHERE id=?", (*allowed.values(), chat_id))
            if not cursor.rowcount:
                raise ValueError("Discussion introuvable.")
            if "title" in allowed:
                db.execute("UPDATE chats SET title_source='manual' WHERE id=?", (chat_id,))
            if "folder" in allowed:
                db.execute("UPDATE chats SET folder_source='manual' WHERE id=?", (chat_id,))

    def label_temporary_chat(self, chat_id, title):
        with self.connect() as db:
            cursor = db.execute(
                "UPDATE chats SET title=? WHERE id=? AND title_source='temporary' AND title IN (?,?)",
                (title, chat_id, "Nouvelle discussion", "New chat"),
            )
        return bool(cursor.rowcount)

    def set_generated_title(self, chat_id, title, *, force=False):
        with self.connect() as db:
            cursor = db.execute(
                "UPDATE chats SET title=?, title_source='generated' WHERE id=? "
                "AND (title_source!='manual' OR ?)",
                (title, chat_id, int(force)),
            )
        return bool(cursor.rowcount)

    def create_folder(self, name):
        if not isinstance(name, str) or not name.strip():
            raise ValueError("Donnez un nom au dossier.")
        name = name.strip()[:60]
        with self.connect() as db:
            row = db.execute("SELECT id FROM folders WHERE name=? COLLATE NOCASE", (name,)).fetchone()
            folder_id = row["id"] if row else str(uuid.uuid4())
            db.execute("INSERT OR IGNORE INTO folders VALUES (?,?)", (folder_id, name))
        return folder_id

    def edit_folder(self, folder_id, name=None, delete=False):
        with self.connect() as db:
            if delete:
                db.execute("UPDATE chats SET folder=NULL WHERE folder=?", (folder_id,))
                db.execute("DELETE FROM folders WHERE id=?", (folder_id,))
            elif isinstance(name, str) and name.strip():
                db.execute("UPDATE folders SET name=? WHERE id=?", (name.strip()[:60], folder_id))
            else:
                raise ValueError("Nom de dossier invalide.")

    def apply_organization(self, groups):
        if not isinstance(groups, list) or not 1 <= len(groups) <= 12:
            raise ValueError("Organisation invalide.")
        before = []
        created = []
        seen = set()
        with self.connect() as db:
            for group in groups:
                if not isinstance(group, dict) or not isinstance(group.get("name"), str):
                    raise ValueError("Dossier proposé invalide.")
                name = group["name"].strip()[:60]
                ids = group.get("chats", [])
                if (not name or not isinstance(ids, list) or not 1 <= len(ids) <= 60
                        or not all(isinstance(item, str) for item in ids)):
                    raise ValueError("Dossier proposé invalide.")
                existing = db.execute("SELECT id FROM folders WHERE name=? COLLATE NOCASE", (name,)).fetchone()
                folder = existing["id"] if existing else str(uuid.uuid4())
                if not existing:
                    db.execute("INSERT INTO folders VALUES (?,?)", (folder, name))
                    created.append(folder)
                for chat_id in ids:
                    if chat_id in seen:
                        raise ValueError("Une discussion apparaît dans plusieurs dossiers.")
                    seen.add(chat_id)
                    row = db.execute(
                        "SELECT folder,folder_source FROM chats WHERE id=?", (chat_id,)
                    ).fetchone()
                    if not row:
                        raise ValueError("Une discussion proposée n’existe plus.")
                    if row["folder_source"] == "manual" and row["folder"]:
                        raise ValueError("Un dossier classé manuellement a changé.")
                    before.append({"id": chat_id, "folder": row["folder"], "source": row["folder_source"], "assigned": folder})
                    db.execute(
                        "UPDATE chats SET folder=?, folder_source='generated' WHERE id=?",
                        (folder, chat_id),
                    )
            db.execute(
                "INSERT OR REPLACE INTO settings VALUES (?,?)",
                ("organization_undo", json.dumps({"before": before, "created": created})),
            )
        return len(before)

    def undo_organization(self):
        snapshot = self.get("organization_undo")
        if not snapshot:
            raise ValueError("Aucune organisation à annuler.")
        with self.connect() as db:
            for item in snapshot["before"]:
                folder = item["folder"]
                if (
                    folder
                    and not db.execute("SELECT 1 FROM folders WHERE id=?", (folder,)).fetchone()
                ):
                    folder = None
                db.execute(
                    "UPDATE chats SET folder=?, folder_source=? WHERE id=? AND folder=? AND folder_source='generated'",
                    (folder, item.get("source","generated"), item["id"], item["assigned"]),
                )
            for folder in snapshot["created"]:
                if not db.execute("SELECT 1 FROM chats WHERE folder=?", (folder,)).fetchone():
                    db.execute("DELETE FROM folders WHERE id=?", (folder,))
            db.execute("DELETE FROM settings WHERE key=?", ("organization_undo",))
