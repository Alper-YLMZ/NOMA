from hashlib import sha256
from pathlib import Path
from types import SimpleNamespace
import io
import json
import os
import tempfile
import threading
import time
import unittest
from unittest.mock import patch

from backend.downloads import Cancelled, download
from backend.space import manage, WEEK


class SpaceTests(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.root = Path(work.name)
        self.cache = b"pinned zip"
        self.catalogue = {
            "models": {"small": {"file": "a.gguf", "size": 20}},
            "runtimes": {"cpu": {"size": len(self.cache), "sha256": sha256(self.cache).hexdigest()}},
            "runtime_version": "test",
        }
        self.service = SimpleNamespace(
            data=self.root, catalogue=self.catalogue,
            job_lock=threading.Lock(), closing=threading.Event(),
            engine=SimpleNamespace(lock=threading.Lock()),
            images=SimpleNamespace(prepare_lock=threading.Lock()),
            web_projects=SimpleNamespace(prepare_lock=threading.Lock()),
        )

    def put(self, rel, raw, *, old=False):
        path = self.root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(raw)
        if old:
            age = time.time() - WEEK * 2
            os.utime(path, (age, age))
        return path

    def inspect(self):
        return manage(self.service, {"action": "inspect"})

    def clean(self, preview):
        return manage(self.service, {"action": "clean", "confirmed": True, "version": preview["version"]})

    def test_only_confirmed_pinned_archives_and_expired_known_partials(self):
        keep = [
            self.put("models/a.gguf", b"active"),
            self.put("models/private.gguf.part", b"unrelated", old=True),
            self.put("studio.sqlite3", b"private"),
            self.put("noma.sqlite3", b"conversations"),
            self.put("images/gallery/secret.png", b"private"),
        ]
        part = self.put("models/a.gguf.part", b"old", old=True)
        archive = self.put("downloads/llama-test-cpu.zip", self.cache)
        item = self.inspect()
        self.assertNotIn("secret", json.dumps(item))
        self.assertNotIn(self.root.name, json.dumps(item))
        self.assertEqual(item["cleanable_count"], 2)
        with self.assertRaisesRegex(ValueError, "Confirmez"):
            manage(self.service, {"action":"clean", "version":item["version"]})
        for lock in (
            self.service.job_lock, self.service.engine.lock,
            self.service.images.prepare_lock, self.service.web_projects.prepare_lock,
        ):
            with lock, self.assertRaisesRegex(ValueError, "tâche"):
                self.clean(item)
        self.assertTrue(part.exists() and archive.exists())
        result = self.clean(item)
        self.assertEqual(result["removed_bytes"], len(self.cache) + 3)
        self.assertEqual(result["cleanable_count"], 0)
        self.assertFalse(part.exists() or archive.exists())
        self.assertTrue(all(path.is_file() for path in keep))

    def test_changed_files_and_wrong_hash_preserved(self):
        part = self.put("models/a.gguf.part", b"start", old=True)
        hint = self.inspect()
        self.assertGreater(hint["cleanable_count"], 0)
        part.write_bytes(b"recent")
        with self.assertRaisesRegex(ValueError, "changé"):
            self.clean(hint)
        bad = self.put("downloads/llama-test-cpu.zip", b"x"*len(self.cache))
        result = self.clean(self.inspect())
        self.assertEqual(result["untouched"], 1)
        self.assertEqual(result["removed_bytes"], 0)
        self.assertTrue(part.is_file() and bad.is_file())

    def test_shared_contents_counted_once_never_cleaned(self):
        part = self.put("models/a.gguf.part", b"copy", old=True)
        other = self.root / "archive"
        os.link(part, other)
        result = self.clean(self.inspect())
        self.assertEqual(result["logical_bytes"], 8)
        self.assertEqual(result["distinct_bytes"], 4)
        self.assertEqual(result["cleanable_count"], 0)
        self.assertTrue(part.is_file() and other.is_file())

    def transfer(self, raw, response, offset=0, stop=False):
        url = "https://example.invalid/local-mirror"
        event = threading.Event()
        spec = {"url": url, "size": len(raw), "sha256": sha256(raw).hexdigest()}
        stream = io.BytesIO(response)
        stream.status = 206 if offset else 200
        stream.headers = {"Content-Range": f"bytes {offset}-{len(raw)-1}/{len(raw)}"}
        def progress(*args):
            if stop:
                event.set()
        with patch("backend.downloads.urllib.request.urlopen", return_value=stream):
            return download(spec, self.root/"example", progress, event)

    def test_partial_resume_and_range_ignored(self):
        p = self.put("example.part", b"abc")
        self.assertEqual(self.transfer(b"abcdef", b"def", 3).read_bytes(), b"abcdef")
        self.assertFalse(p.exists())
        self.put("example.part", b"zzz")
        self.assertEqual(self.transfer(b"newabc", b"newabc").read_bytes(), b"newabc")

    def test_refuse_redirect_partial_size_and_interruption(self):
        original = self.put("source", b"keep")
        part = self.root/"example.part"
        os.link(original, part)
        with self.assertRaisesRegex(ValueError, "indépendant"):
            self.transfer(b"ok", b"ok")
        self.assertEqual(original.read_bytes(), b"keep")
        part.unlink()
        with self.assertRaisesRegex(ValueError, "taille"):
            self.transfer(b"ok", b"excessive")
        self.assertEqual(part.stat().st_size, 0)
        with self.assertRaises(Cancelled):
            self.transfer(b"ok", b"ok", stop=True)
        self.assertTrue(part.exists())
        self.assertFalse((self.root/"example").exists())
        self.assertEqual(self.transfer(b"ok", b"").read_bytes(), b"ok")
