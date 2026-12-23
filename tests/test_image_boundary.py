"""Regression tests for the shipped image decoders and the dependency review."""

import base64
import contextlib
import io
from pathlib import Path
import unittest
from unittest.mock import Mock, patch

from PIL import Image

from backend.vision import normalize_image
from scripts.audit_python import assess
from scripts.image_boundary import check_image_modules, is_image_math


class ImageBoundaryTests(unittest.TestCase):
    def test_extensions_stubs_and_bytecode_are_excluded(self):
        for member in ("PIL/ImageMath.py", "PIL/_imagingmath.pyi",
                       "PIL/_imagingmath.cp313-win_amd64.pyd", "PIL/__pycache__/ImageMath.cpython-313.pyc"):
            self.assertTrue(is_image_math(member))
            with self.assertRaisesRegex(ValueError, "Unexpected Pillow"):
                check_image_modules([member])
        self.assertFalse(is_image_math("PIL/_imaging.cp313-win_amd64.pyd"))
        with self.assertRaisesRegex(ValueError, "Incomplete"):
            check_image_modules(["PIL/Image.py"])

    def test_mislabeled_images_cannot_select_an_unrelated_decoder(self):
        stream = io.BytesIO()
        Image.new("RGB", (4, 4), "blue").save(stream, format="TIFF")
        data = "data:image/png;base64," + base64.b64encode(stream.getvalue()).decode()
        with patch("PIL.TiffImagePlugin._accept", side_effect=AssertionError("Unexpected decoder")):
            with self.assertRaises(ValueError):
                normalize_image(data)
        with patch("backend.vision.Image.open", wraps=Image.open) as reader:
            with self.assertRaises(ValueError):
                normalize_image(data)
            self.assertEqual(reader.call_args.kwargs["formats"], ("JPEG", "PNG", "WEBP"))

    def test_supported_photo_formats_round_trip(self):
        for codec in ("PNG", "JPEG", "WEBP"):
            stream = io.BytesIO()
            Image.new("RGB", (15, 8), "blue").save(stream, format=codec)
            data = "data:image/" + codec.lower() + ";base64," + base64.b64encode(stream.getvalue()).decode()
            result = normalize_image(data)
            self.assertTrue(result.startswith("data:image/jpeg;base64,"))
            with Image.open(io.BytesIO(base64.b64decode(result.split(",")[1]))) as image:
                self.assertEqual(image.size, (15, 8))
                self.assertEqual(image.format, "JPEG")


class DependencyAuditTests(unittest.TestCase):
    def setUp(self):
        root = Path(__file__).resolve().parents[1]
        packages = [
            line.split("==") for name in ("requirements.txt", "requirements-dev.txt")
            for line in (root / name).read_text(encoding="utf-8").splitlines() if "==" in line
        ]
        self.items = {name.lower(): {"name": name, "version": version, "vulns": []}
                      for name, version in packages}
        self.report = {"dependencies": list(self.items.values())}
        self.issue = {"id": "CVE-2026-137940", "aliases": ["GHSA-rr9w-vmjp-9cg9"], "fix_versions": []}
        self.verify = Mock()
        self.output = io.StringIO()

    def check(self, status=1):
        with contextlib.redirect_stdout(self.output):
            assess(self.report, status, self.verify)

    def test_audit_cannot_silently_drop_a_package_or_fail(self):
        self.check(status=0)
        self.verify.assert_not_called()
        with self.assertRaises(ValueError):
            self.check(status=2)
        self.report["dependencies"].pop()
        with self.assertRaises(ValueError):
            self.check(status=0)

    def test_only_the_proven_module_exclusion_can_pass(self):
        self.items["pillow"]["vulns"] = [self.issue]
        self.check()
        self.assertIn(self.issue["id"], self.output.getvalue())
        self.verify.assert_called_once()
        self.verify.side_effect = ValueError("affected extension included")
        with self.assertRaisesRegex(ValueError, "affected extension included"):
            self.check()

    def test_other_advisories_packages_and_available_fixes_block_release(self):
        for package, issue in (
            ("psutil", self.issue),
            ("pillow", dict(self.issue, fix_versions=["13.0.1"])),
            ("pillow", dict(self.issue, id="different-advisory")),
        ):
            with self.subTest(package=package, issue=issue):
                self.items[package]["vulns"] = [issue]
                with self.assertRaises(ValueError):
                    self.check()
                self.items[package]["vulns"] = []
        self.verify.assert_not_called()
