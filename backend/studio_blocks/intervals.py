"""Date, resource and overlap invariants shared by forms, SQLite and tests."""

from contextlib import contextmanager
from datetime import date
from pathlib import Path
import re
import sqlite3


def valid_day(day):
    try:
        if not isinstance(day, str) or date.fromisoformat(day).isoformat() != day:
            raise ValueError()
    except ValueError:
        raise ValueError("Choisissez une date valide.") from None
    return day


def identifier(value):
    if not re.fullmatch(r"[1-9][0-9]{0,15}", str(value)):
        raise ValueError("Choisissez une référence valide.")
    return int(value)


def time_slot(start, end):
    for value in (start, end):
        if not isinstance(value, str) or not re.fullmatch(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]", value):
            raise ValueError("Indiquez les deux heures au format HH:MM.")
    if start >= end:
        raise ValueError("La fin doit être strictement postérieure au début.")


class Agenda:
    def __init__(self, path, resources):
        self.path = path
        with self.connect() as conn:
            conn.executescript(Path(__file__).with_name("schema.sql").read_text(encoding="utf-8"))
            conn.executemany("INSERT OR IGNORE INTO resources(name) VALUES (?)", [(s,) for s in resources])

    @contextmanager
    def connect(self):
        conn = sqlite3.connect(self.path, timeout=3)
        conn.row_factory = sqlite3.Row
        try:
            conn.execute("PRAGMA foreign_keys = ON")
            with conn:
                yield conn
        finally:
            conn.close()

    def resources(self):
        with self.connect() as conn:
            return conn.execute("SELECT id, name FROM resources ORDER BY id").fetchall()

    def list(self, day="", resource=""):
        query = ("SELECT r.*, s.name FROM reservations AS r "
                 "JOIN resources AS s ON s.id=r.resource_id WHERE 1=1")
        args = []
        if day:
            query += " AND r.day=?"
            args.append(valid_day(day))
        if resource:
            query += " AND r.resource_id=?"
            args.append(identifier(resource))
        with self.connect() as conn:
            return conn.execute(query+" ORDER BY r.day,r.begins,s.name", args).fetchall()

    def read(self, booking):
        with self.connect() as conn:
            row = conn.execute("SELECT * FROM reservations WHERE id=?", (identifier(booking),)).fetchone()
            if row is None:
                raise ValueError("Cette réservation n’existe plus.")
            return row

    def save(self, resource, day, start, end, label="Réservation", booking=None):
        day = valid_day(day)
        time_slot(start, end)
        resource = identifier(resource)
        booking = identifier(booking) if booking is not None else None
        label = (label or "").strip() or "Réservation"
        if len(label) > 120 or any(ord(char) < 32 for char in label):
            raise ValueError("Le libellé est limité à 120 caractères sur une ligne.")
        fields = (resource, day, start, end, label)
        with self.connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            if not conn.execute("SELECT id FROM resources WHERE id=?", (resource,)).fetchone():
                raise ValueError("Cette ressource est inconnue.")
            try:
                if booking is None:
                    return conn.execute(
                        "INSERT INTO reservations(resource_id,day,begins,ends,label) VALUES (?,?,?,?,?)",
                        fields,
                    ).lastrowid
                row = conn.execute(
                    "UPDATE reservations SET resource_id=?,day=?,begins=?,ends=?,label=? WHERE id=?",
                    (*fields, booking),
                )
                if not row.rowcount:
                    raise ValueError("Cette réservation n’existe plus.")
                return booking
            except sqlite3.IntegrityError as exc:
                if "overlap" in str(exc):
                    raise ValueError("Conflit de réservation. Ce créneau est déjà occupé.") from None
                raise ValueError("Cette réservation est invalide.") from None

    def cancel(self, booking):
        with self.connect() as conn:
            if not conn.execute("DELETE FROM reservations WHERE id=?", (identifier(booking),)).rowcount:
                raise ValueError("Cette réservation n’existe plus.")
