"""Derive loadable file hashes from the catalogue's verified upstream ZIPs."""

import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import sys
import threading
import zipfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))


def main():
    from backend.downloads import download

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, required=True)
    args = parser.parse_args()
    catalogue = json.loads((ROOT / "backend/catalogue.json").read_text(encoding="utf-8"))
    manifest = {}
    for backend, spec in catalogue["runtimes"].items():
        hashes = {}
        for archive in [spec, *spec.get("dependencies", [])]:
            path = download(
                archive,
                args.cache / (archive["sha256"] + ".zip"),
                lambda *_: None,
                threading.Event(),
            )
            with zipfile.ZipFile(path) as source:
                for member in source.infolist():
                    name = PurePosixPath(member.filename)
                    if name.suffix.lower() != ".dll" and name.name.lower() != "llama-server.exe":
                        continue
                    if name.is_absolute() or ".." in name.parts:
                        raise ValueError("Invalid upstream path")
                    with source.open(member) as stream:
                        hashes[name.as_posix()] = hashlib.file_digest(stream, "sha256").hexdigest()
        manifest[backend] = {
            "archives": [a["sha256"] for a in [spec, *spec.get("dependencies", [])]],
            "files": hashes,
        }
        print(backend, len(hashes), flush=True)
    target = ROOT / "backend/runtime_digests.json"
    target.write_text(
        json.dumps(
            {"version": catalogue["runtime_version"], "backends": manifest},
            sort_keys=True,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
