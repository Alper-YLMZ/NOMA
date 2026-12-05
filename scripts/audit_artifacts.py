"""Read-only provenance audit. Never execute, restore or upload audited files."""

import hashlib
import importlib.metadata
import io
import json
from pathlib import Path
import urllib.request
import zipfile
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))


def get_json(url):
    with urllib.request.urlopen(
        urllib.request.Request(url, headers={"User-Agent": "NOMA-provenance-audit"}), timeout=30
    ) as response:
        return json.load(response)


def digest(path):
    sha = hashlib.sha256()
    with open(path, "rb") as stream:
        for block in iter(lambda: stream.read(8 * 1024 * 1024), b""):
            sha.update(block)
    return sha.hexdigest()


def main():
    catalogue = json.loads((ROOT / "backend/catalogue.json").read_text(encoding="utf-8"))
    from backend.vision import PROJECTORS

    report = {"models": [], "runtime": [], "pyinstaller": {}}
    specs = list(catalogue["models"].values()) + list(PROJECTORS.values())
    for spec in specs:
        path = ROOT / "data/models" / spec["file"]
        if not path.exists():
            continue
        prefix, rest = spec["url"].split("/resolve/", 1)
        repo = prefix.split("huggingface.co/", 1)[1]
        revision, filename = rest.split("/", 1)
        metadata = get_json(
            f"https://huggingface.co/api/models/{repo}/revision/{revision}?blobs=true"
        )
        remote = next(file for file in metadata["siblings"] if file["rfilename"] == filename)
        actual = digest(path)
        item = dict(
            file=path.name,
            size=path.stat().st_size,
            sha256=actual,
            matches_catalogue=actual == spec["sha256"],
            matches_pinned_huggingface=actual == remote["lfs"]["sha256"],
            repo=repo,
            revision=revision,
        )
        report["models"].append(item)
        print(
            "MODEL",
            path.name,
            item["matches_catalogue"],
            item["matches_pinned_huggingface"],
            flush=True,
        )
    release = get_json(
        "https://api.github.com/repos/ggml-org/llama.cpp/releases/tags/"
        + catalogue["runtime_version"]
    )
    for backend, spec in catalogue["runtimes"].items():
        asset = next(
            item for item in release["assets"] if item["browser_download_url"] == spec["url"]
        )
        with urllib.request.urlopen(spec["url"], timeout=30) as response:
            archive = response.read()
        archive_hash = hashlib.sha256(archive).hexdigest()
        item = dict(
            backend=backend,
            archive_sha256=archive_hash,
            matches_catalogue=archive_hash == spec["sha256"],
            matches_github_release=asset["digest"] == "sha256:" + archive_hash,
            files=[],
            mismatches=[],
        )
        folder = ROOT / "data/runtime" / catalogue["runtime_version"] / backend
        with zipfile.ZipFile(io.BytesIO(archive)) as zipped:
            for member in zipped.infolist():
                if Path(member.filename).suffix.lower() not in (".exe", ".dll"):
                    continue
                path = folder / member.filename
                expected = hashlib.sha256(zipped.read(member)).hexdigest()
                matched = path.exists() and digest(path) == expected
                item["files"].append(dict(file=member.filename, matches=matched))
                if not matched:
                    item["mismatches"].append(member.filename)
        report["runtime"].append(item)
        print(
            "RUNTIME",
            backend,
            "archive",
            item["matches_github_release"],
            "native_files",
            len(item["files"]),
            "mismatches",
            len(item["mismatches"]),
            flush=True,
        )
    version = importlib.metadata.version("pyinstaller")
    metadata = get_json(f"https://pypi.org/pypi/pyinstaller/{version}/json")
    wheel = next(item for item in metadata["urls"] if item["filename"].endswith("win_amd64.whl"))
    with urllib.request.urlopen(wheel["url"], timeout=30) as response:
        content = response.read()
    distribution = importlib.metadata.distribution("pyinstaller")
    bootloaders = []
    with zipfile.ZipFile(io.BytesIO(content)) as zipped:
        for member in zipped.namelist():
            if member.startswith("PyInstaller/bootloader/Windows-64bit-intel/") and member.endswith(
                ".exe"
            ):
                path = distribution.locate_file(member)
                bootloaders.append(
                    dict(
                        file=member,
                        matches_official_wheel=path.exists()
                        and digest(path) == hashlib.sha256(zipped.read(member)).hexdigest(),
                    )
                )
    report["pyinstaller"] = dict(
        version=version,
        wheel_sha256=hashlib.sha256(content).hexdigest(),
        wheel_matches_pypi=hashlib.sha256(content).hexdigest() == wheel["digests"]["sha256"],
        bootloaders=bootloaders,
    )
    print("PYINSTALLER", json.dumps(report["pyinstaller"]), flush=True)
    (ROOT / "validation/provenance-audit.json").write_text(
        json.dumps(report, indent=2), encoding="utf-8"
    )


if __name__ == "__main__":
    main()
