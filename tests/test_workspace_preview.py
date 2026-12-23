"""Integration checks for revision-scoped local previews and independent reviews."""

from pathlib import Path
import tempfile
import threading
from types import SimpleNamespace
import unittest
from unittest.mock import Mock
from urllib.request import urlopen

from backend.studio import Studio
from backend.studio_web import WebProjects
from backend.service import Service


class LocalPreviewTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        data = Path(directory.name)
        studio = Studio(data / "studio.sqlite3")
        self.service = SimpleNamespace(
            data=data,
            studio=studio,
            closing=threading.Event(),
            verify_command=Mock(return_value=None),
        )
        self.manager = WebProjects(self.service)
        self.addCleanup(self.manager.stop)
        initial = studio.create("Discussion", unfiled=True)
        self.key = initial["id"]
        self.state = studio.save(
            self.key, 0, "edit", [{"path": "index.html", "content": "<title>Local preview</title>"}]
        )
        self.rev = self.state["revision"]

    def test_discussion_can_be_filed_without_losing_files(self):
        updated = self.service.studio.organize(self.key, self.rev, "Prototype")
        self.assertFalse(updated["unfiled"])
        self.assertEqual(updated["files"], self.state["files"])
        self.assertEqual(updated["title"], "Prototype")

    def test_readonly_and_confirmation_are_enforced(self):
        with self.assertRaises(ValueError):
            self.manager.start(self.key, self.rev, "index.html", False)
        self.service.studio.permissions(self.key, self.rev, "read")
        with self.assertRaises(ValueError):
            self.manager.start(self.key, self.rev, "index.html", True)
        self.assertIsNone(self.manager.status(self.key)["url"])

    def test_stale_and_reviewed_revisions(self):
        with self.assertRaises(ValueError):
            self.manager.start(self.key, self.rev - 1, "index.html", True)
        self.service.verify_command.return_value = {
            "verdict": "revise",
            "reason": "Review rejected",
            "model": "test",
            "name": "test",
            "seconds": 0,
        }
        with self.assertRaises(ValueError):
            self.manager.start(self.key, self.rev, "index.html", True)
        self.assertIsNone(self.manager.status(self.key)["url"])

    def test_snapshot_is_servable_and_stops(self):
        location = self.manager.start(self.key, self.rev, "index.html", True)["url"]
        with urlopen(location, timeout=3) as shell:
            self.assertIn(b'src="app/index.html"', shell.read())
        with urlopen(location + "app/", timeout=3) as page:
            self.assertEqual(page.read(), b"<title>Local preview</title>")
            self.assertIn("sandbox", page.headers["Content-Security-Policy"])
        self.assertIsNone(self.manager.status("other")["url"])
        self.manager.stop(self.key)
        self.assertIsNone(self.manager.status(self.key)["url"])
        with self.assertRaises(OSError):
            urlopen(location, timeout=1)

    def test_detects_missing_web_dependency(self):
        from backend.studio_assets import missing_assets

        self.assertEqual(
            missing_assets(
                {"ui/home.html": '<script src="../app.js?v=3"></script>'}, "ui/home.html"
            ),
            ["app.js"],
        )
        with self.assertRaises(ValueError):
            missing_assets(
                {"index.html": '<link rel="stylesheet" href="https://example.org/theme.css">'},
                "index.html",
            )

    def test_duplicate_weights_are_not_independent(self):
        svc = Service.__new__(Service)
        models = [
            {"id": key, "sha256": digest} for key, digest in [("author", "a"), ("alias", "a")]
        ]
        svc.catalogue = {"models": {m["id"]: m for m in models}}
        with self.assertRaisesRegex(ValueError, "indépendant"):
            svc.review_models("review", "author", True, models)
