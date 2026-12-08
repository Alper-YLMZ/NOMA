import base64
import hashlib
import io
import shutil
import subprocess
import tempfile
import time
import unittest
import zipfile
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock

from backend import benchmarks, calibration
from backend.hardware import GIB
from backend.service import Service
from backend.studio import Studio
from backend.studio_git import bundle
from backend.studio_packages import wheel_sources
from backend.studio_tools import command


class CalibrationTests(unittest.TestCase):
    def test_cache_requires_matching_device_protocol_and_driver(self):
        hw = dict(cores=4, ram=16 * GIB, calibration_signature="driver-1")
        service = SimpleNamespace(
            hardware=hw,
            catalogue={"runtime_version": "v1"},
            monitor=SimpleNamespace(warm=lambda: False, state={}),
        )
        model = {"id": "small", "sha256": "weight"}
        row = dict(
            model_id="small",
            model_sha256="weight",
            suite=benchmarks.SUITE,
            runtime="v1",
            calibration_signature="driver-1",
            backend="cpu",
            on_battery=False,
            at=time.time(),
            protocol=dict(threads=3, context=4096, personalized=False),
        )
        self.assertIs(calibration.reusable([row], model, "cpu", service, "quick"), row)
        for key, value in (
            ("calibration_signature", "driver-2"),
            ("at", 0),
            ("model_sha256", "other"),
            ("on_battery", True),
            ("suite", benchmarks.EXTENDED_SUITE),
        ):
            with self.subTest(key=key):
                self.assertIsNone(
                    calibration.reusable([{**row, key: value}], model, "cpu", service, "quick")
                )

    def test_ranking_trades_quality_for_visible_latency_by_level(self):
        def row(name, passed, ttft, elapsed):
            return dict(
                model_id=name,
                quality={"categories": {"math": {"passed": passed, "total": 10}}, "total": 10},
                first_token=ttft,
                load_seconds=1,
                elapsed_seconds=elapsed,
                resources={"available_min_bytes": 4 * GIB},
            )

        fast = row("light", 6, 0.15, 10)
        accurate = row("large", 10, 8, 90)
        self.assertIs(calibration.ranking([fast, accurate], "instant")[0], fast)
        self.assertIs(calibration.ranking([fast, accurate], "deep")[0], accurate)

    def test_empty_or_assistant_last_message_refused_before_model_loading(self):
        service = Service.__new__(Service)
        for role, content in (("user", "  "), ("assistant", "previous text")):
            with self.assertRaisesRegex(ValueError, "dernier message"):
                service.chat(
                    {"mode": "auto", "messages": [{"role": role, "content": content}]}, Mock()
                )


class StudioChecks(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path = Path(self.temp.name) / "studio.sqlite"
        self.studio = Studio(self.path)
        self.key = self.studio.create("Projet de validation")["id"]

    def test_revocation_invalidates_proposal_and_durable_task(self):
        self.studio.permissions(self.key, 0, "workspace")
        point = dict(
            task="valider", context="valider", files=[], attempt=1, proposal_id=None, thread_id=None
        )
        self.studio.task_checkpoint(self.key, 1, point)
        self.assertEqual(Studio(self.path).state(self.key)["checkpoint"], point)
        self.studio.permissions(self.key, 1, "read")
        self.assertIsNone(self.studio.state(self.key)["checkpoint"])
        with self.assertRaises(ValueError):
            self.studio.task_checkpoint(self.key, 1, point)
        with self.assertRaises(ValueError):
            self.studio.save(self.key, 2, "edit", [{"path": "demo.py", "content": "print(1)"}])

    def test_extended_review_binds_distinct_model_to_current_proposal(self):
        self.studio.permissions(self.key, 0, "extended")
        proposal = self.studio.stage(
            self.key,
            1,
            "Square",
            [{"path": "square.py", "content": "square = lambda n: n*n"}],
            [],
            author="writer",
        )["proposal"]["id"]
        with self.assertRaises(ValueError):
            self.studio.save(self.key, 1, "apply", proposal_id=proposal)
        with self.assertRaises(ValueError):
            self.studio.record_review(
                self.key, 1, proposal, {"model": "writer", "verdict": "accept"}
            )
        self.studio.record_review(self.key, 1, proposal, {"model": "second", "verdict": "revise"})
        with self.assertRaises(ValueError):
            self.studio.save(self.key, 1, "apply", proposal_id=proposal)
        self.studio.record_review(self.key, 1, proposal, {"model": "second", "verdict": "accept"})
        self.assertIn(
            "square.py", self.studio.save(self.key, 1, "apply", proposal_id=proposal)["files"]
        )

    @unittest.skipUnless(shutil.which("git"), "Git required for interoperability")
    def test_git_reads_exported_objects_and_revision_history(self):
        path = Path(self.temp.name)
        archive = path / "project.bundle"
        archive.write_bytes(
            bundle([({"src/a.py": "x = 1"}, 1, 1000), ({"src/a.py": "x = 2"}, 2, 2000)])
        )
        repo = path / "clone"
        subprocess.run(["git", "clone", "--bare", "--quiet", str(archive), str(repo)], check=True)
        for ref, expected in (("HEAD:src/a.py", b"x = 2"), ("HEAD~1:src/a.py", b"x = 1")):
            self.assertEqual(
                subprocess.check_output(["git", "-C", str(repo), "show", ref]), expected
            )
        subprocess.run(
            ["git", "-C", str(repo), "fsck", "--strict"], check=True, capture_output=True
        )

    def test_wheel_checks_source_digest_and_requires_pure_tag(self):
        blob = b"def square(n): return n*n"
        digest = base64.urlsafe_b64encode(hashlib.sha256(blob).digest()).decode().rstrip("=")

        def make(content, tag):
            buf = io.BytesIO()
            with zipfile.ZipFile(buf, "w") as wheel:
                wheel.writestr("demo.py", content)
                wheel.writestr("demo.dist-info/WHEEL", "Root-Is-Purelib: true\nTag: " + tag)
                wheel.writestr("demo.dist-info/RECORD", f"demo.py,sha256={digest},{len(blob)}")
            return base64.b64encode(buf.getvalue()).decode()

        sources, checksum = wheel_sources(make(blob, "py3-none-any"))
        self.assertEqual(sources, [{"path": "demo.py", "content": blob.decode()}])
        self.assertEqual(len(checksum), 64)
        for content, tag in ((b"changed", "py3-none-any"), (blob, "cp313-win_amd64")):
            with self.assertRaises(ValueError):
                wheel_sources(make(content, tag))

    def test_readonly_and_empty_python_suite_are_not_successes(self):
        with self.assertRaisesRegex(ValueError, "lecture seule"):
            command({"demo.py": "pass"}, "python demo.py", "read")
        with self.assertRaises(ValueError):
            command({"demo.py": "pass"}, "test-python", "workspace")
