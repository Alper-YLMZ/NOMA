import hashlib
import threading
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

from backend.context_benchmark import retrieval_cases
from backend.image_generation import LocalImages, RenderFailure
from backend.integrity import IntegrityChecks


class VerifiedResourcesTests(unittest.TestCase):
    def test_context_registers_fit_the_actual_tokenizer(self):
        engine = Mock(context=2048)
        engine.json.side_effect = lambda route, payload: {"tokens": payload["content"].split()}
        cases = list(retrieval_cases(engine, threading.Event()))
        for (name, text, answer, count), ratio in zip(cases, (0.25, 0.50, 0.75)):
            self.assertEqual(name, f"window_{int(100 * ratio)}")
            self.assertLessEqual(count, ratio * engine.context)
            self.assertGreater(count, ratio * engine.context - 20)
            self.assertEqual(text.count(answer.upper()), 1)

    def test_digest_cache_and_unknown_library(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            cancel = threading.Event()
            checks = IntegrityChecks()
            path = root / "expected.dll"
            path.write_bytes(b"first")
            manifest = {path.name: hashlib.sha256(path.read_bytes()).hexdigest()}
            self.assertTrue(checks.runtime(root, manifest, cancel))
            path.write_bytes(b"other")
            self.assertFalse(checks.runtime(root, manifest, cancel))
            (root / "unlisted.dll").touch()
            with self.assertRaisesRegex(ValueError, "imprévue"):
                checks.runtime(root, manifest, cancel)

    def test_renderer_retries_driver_failure_only(self):
        with tempfile.TemporaryDirectory() as temp:
            service = Mock()
            service.data = Path(temp)
            service.cancel = threading.Event()
            for error, retries in ((RenderFailure("driver"), 2), (RuntimeError("governor"), 1)):
                with self.subTest(error=type(error)):
                    gallery = LocalImages(service)
                    with (
                        patch.object(
                            gallery, "_render", side_effect=[error, {"image_id": "id"}]
                        ) as render,
                        patch.object(gallery, "status", return_value={"ready": True}),
                    ):
                        gallery._job("generate", "cup", "vulkan")
                    self.assertEqual(render.call_count, retries)
                    self.assertFalse(gallery.last["active"])
                    if retries == 2:
                        self.assertEqual(gallery.last["backend"], "cpu")
                    else:
                        self.assertTrue(gallery.last["error"])
