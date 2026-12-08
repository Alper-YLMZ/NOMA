"""Regression checks for the public boundary, not the developer's private workspace."""

from pathlib import Path
import tempfile
import unittest
import struct

from backend.service import Service
from scripts.package_source import source_files


class PublicationTests(unittest.TestCase):
    def test_windows_icon_contains_all_requested_sizes(self):
        data = (Path(__file__).parents[1] / "public/assets/noma.ico").read_bytes()
        reserved, kind, count = struct.unpack_from("<HHH", data)
        self.assertEqual((reserved, kind, count), (0, 1, 9))
        sizes = []
        for i in range(count):
            width, height, _, _, _, _, length, offset = struct.unpack_from(
                "<BBBBHHII", data, 6 + i * 16
            )
            self.assertEqual(width, height)
            sizes.append(width or 256)
            self.assertLessEqual(offset + length, len(data))
            self.assertTrue(data[offset : offset + 8].startswith(b"\x89PNG"))
        self.assertEqual(sizes, [16, 20, 24, 32, 40, 48, 64, 128, 256])

    def test_source_export_excludes_nested_secrets_databases_and_local_instructions(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder).resolve()
            for name in [
                "README.md",
                "src/main.jsx",
                "backend/core.py",
                "docs/.env.local",
                "docs/private.key",
                "docs/credentials.json",
                "docs/history.sqlite3-wal",
                "docs/__pycache__/cached.py",
                "docs/GRAPHIFY.md",
                "benchmarks/results/private-machine.json",
                "docs/images/private-monitor.jpg",
                "public/assets/noma-mark-1024.png",
                "AGENTS.md",
                "data/chats.json",
            ]:
                p = root / name
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_text("test", encoding="utf-8")
            names = {p.relative_to(root).as_posix() for p in source_files(root)}
            self.assertEqual(names, {"README.md", "src/main.jsx", "backend/core.py"})

    def test_malformed_chat_items_fail_validation_before_accessing_hardware(self):
        service = Service.__new__(Service)
        for item in [None, "message", 42, ["user"], {}]:
            with self.subTest(item=item), self.assertRaisesRegex(ValueError, "Message invalide"):
                service.chat({"mode": "instant", "messages": [item]}, lambda *_: None)


if __name__ == "__main__":
    unittest.main()
