"""Export an explicit source allowlist; never package a working directory wholesale."""

import hashlib
import json
from pathlib import Path
import zipfile

ROOT = Path(__file__).resolve().parents[1]
DIRECTORIES = (
    ".github",
    "backend",
    "benchmarks",
    "docs",
    "public",
    "scripts",
    "setup",
    "src",
    "tests",
    "worker",
)
FILES = (
    ".gitignore",
    ".gitattributes",
    ".editorconfig",
    ".npmrc",
    "CHANGELOG.md",
    "CODE_OF_CONDUCT.md",
    "CONTRIBUTING.md",
    "LICENSE",
    "README.md",
    "README.fr.md",
    "SECURITY.md",
    "THIRD_PARTY_NOTICES.md",
    "index.html",
    "noma.py",
    "package.json",
    "package-lock.json",
    "pyproject.toml",
    "requirements.txt",
    "requirements-dev.txt",
    "vite.config.mjs",
    "validation/README.md",
)


PRIVATE_PARTS = {
    "__pycache__",
    ".agents",
    ".codex",
    ".openai",
    ".openia",
    ".git",
    ".venv",
    "node_modules",
    ".graphify",
    "graphify-out",
    ".graphify-local",
    ".pytest_cache",
    ".ruff_cache",
}
LOCAL_DOCS = {
    "GITHUB-PROJECT.md",
    "GRAPHIFY.md",
    "PORTFOLIO.md",
    "REFONTE_AUDIT.md",
}
PUBLIC_SCREENSHOTS = {
    "docs/images/noma-chat-0.5.0.jpg",
    "docs/images/noma-studio-0.6.0.webp",
    "docs/images/noma-studio-0.8.0.png",
    "docs/images/noma-chat-0.8.3.png",
    "docs/images/noma-reasoning-0.8.3.png",
    "docs/images/noma-setup-0.8.3.png",
    "docs/images/noma-chat-0.8.5-en.png",
    "docs/images/noma-chat-0.8.5-fr.png",
    "docs/images/noma-modes-0.8.5-en.png",
    "docs/images/noma-modes-0.8.5-fr.png",
    "docs/images/noma-settings-0.8.5-en.png",
    "docs/images/noma-settings-0.8.5-fr.png",
    "docs/images/noma-setup-0.8.5-en.png",
    "docs/images/noma-setup-0.8.5-fr.png",
    "docs/images/noma-studio-0.8.5-en.png",
    "docs/images/noma-studio-0.8.5-fr.png",
}
PRIVATE_SUFFIXES = {
    ".exe",
    ".dll",
    ".pyc",
    ".pyd",
    ".gguf",
    ".part",
    ".sqlite3",
    ".sqlite",
    ".db",
    ".log",
    ".pem",
    ".key",
    ".pfx",
    ".p12",
    ".zip",
    ".whl",
    ".tmp",
}


def source_files(root=ROOT):
    """One shared allowlist for source archives and publication staging."""
    root = Path(root).resolve()
    paths = [root / path for path in FILES]
    for directory in DIRECTORIES:
        paths.extend(path for path in (root / directory).rglob("*") if path.is_file())
    paths = sorted(set(path for path in paths if path.is_file()))
    result = []
    for path in paths:
        relative = path.relative_to(root)
        name = path.name.lower()
        if (
            PRIVATE_PARTS.intersection(relative.parts)
            or path.suffix.lower() in PRIVATE_SUFFIXES
            or name.startswith(".env")
            or name in {"auth.json", "session.json", "credentials.json"}
            or any(
                name.endswith(suffix + tail)
                for suffix in (".db", ".sqlite", ".sqlite3")
                for tail in ("-wal", "-shm")
            )
            or name == ".graphifyignore"
            or (relative.parts[0] == "docs" and (path.name in LOCAL_DOCS or name.startswith("release-0.")))
            or (relative.parts[:2] == ("benchmarks", "results") and name != "desktop-0.6.0.csv")
            or (relative.parts[:2] == ("docs", "images") and relative.as_posix() not in PUBLIC_SCREENSHOTS)
            or (relative.parts[:2] == ("public", "assets") and name.startswith("noma-mark-") and path.suffix.lower() == ".png")
        ):
            continue
        if path.is_symlink() or not path.resolve().is_relative_to(root):
            raise ValueError(f"Lien de fichier inattendu : {relative}")
        result.append(path)
    return result


def main():
    version = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]
    destination = ROOT / "release" / f"NOMA-Source-{version}.zip"
    if destination.exists():
        raise SystemExit("Cette archive existe déjà ; utilisez une nouvelle version.")
    destination.parent.mkdir(exist_ok=True)
    paths = source_files()
    names = []
    temporary = destination.with_suffix(".tmp")
    with zipfile.ZipFile(
        temporary, "w", zipfile.ZIP_DEFLATED, compresslevel=9, strict_timestamps=False
    ) as archive:
        for path in paths:
            relative = path.relative_to(ROOT)
            archive.write(path, "noma/" + relative.as_posix())
            names.append(relative.as_posix())
    temporary.replace(destination)
    manifest = {
        "file": destination.name,
        "sha256": hashlib.sha256(destination.read_bytes()).hexdigest(),
        "bytes": destination.stat().st_size,
        "files": names,
    }
    destination.with_suffix(".manifest.json").write_text(
        json.dumps(manifest, indent=2), encoding="utf-8"
    )
    print(json.dumps({key: value for key, value in manifest.items() if key != "files"}, indent=2))


if __name__ == "__main__":
    main()
