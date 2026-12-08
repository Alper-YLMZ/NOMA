"""Read-only checks on the exact public source allowlist. No uploads or model loading."""

import json
import re

from package_source import ROOT, source_files
from build_transparent import ARTIFACTS


def main():
    paths = source_files()
    selected = {p.relative_to(ROOT).as_posix() for p in paths}
    required = {
        "README.md",
        "LICENSE",
        "SECURITY.md",
        "CONTRIBUTING.md",
        "CODE_OF_CONDUCT.md",
        "CHANGELOG.md",
        ".github/PULL_REQUEST_TEMPLATE.md",
        ".github/dependabot.yml",
        ".github/ISSUE_TEMPLATE/bug_report.md",
        ".github/workflows/ci.yml",
    }
    issues = ["Missing required file: " + name for name in sorted(required - selected)]
    local_config = {".agents", ".codex", ".openai", ".openia"}
    issues.extend(
        "Local assistant configuration in public sources: " + name
        for name in sorted(selected)
        if local_config.intersection(part.lower() for part in name.split("/"))
        or name.lower().endswith("/.graphifyignore")
        or name.lower() == ".graphifyignore"
    )
    secret = re.compile(
        r"gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}|hf_[A-Za-z0-9]{30,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----"
    )
    personal = re.compile(
        r"[A-Za-z]:[\\/]+Users[\\/]+(?!Public\b|Default\b|<|\$|\*)[A-Za-z0-9][^\\/\s\"']+", re.I
    )
    for path in paths:
        name = path.relative_to(ROOT).as_posix()
        if path.stat().st_size > 8 * 1024**2:
            issues.append("File exceeds 8 MiB: " + name)
        try:
            text = path.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            continue
        if secret.search(text) or personal.search(text):
            issues.append("Potential credential or personal path (review locally): " + name)
        if path.suffix == ".py":
            try:
                compile(text, str(path), "exec")
            except SyntaxError:
                issues.append("Python syntax error: " + name)
        if path.suffix == ".md":
            for link in re.findall(r"!?\[[^\]]*\]\(([^)]+)\)", text):
                link = link.split("#", 1)[0].strip("<>")
                if not link or ":" in link or link.startswith("/"):
                    continue
                target = (path.parent / link).resolve()
                if not target.is_file() or not target.is_relative_to(ROOT):
                    issues.append(f"Broken local link in {name}: {link}")
        if name.startswith(".github/workflows/"):
            for action in re.findall(r"uses:\s*([^\s#]+)", text):
                if not action.startswith("./") and not re.fullmatch(r"[^@]+@[a-f0-9]{40}", action):
                    issues.append(f"Action not pinned to a full commit in {name}: {action}")
    version = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]
    for name, pin in re.findall(
        r"^(psutil|Pillow)==([^\s]+)$",
        (ROOT / "requirements.txt").read_text(encoding="utf-8"),
        re.M,
    ):
        if f"{name.lower()}-{pin}.whl" not in ARTIFACTS:
            issues.append("Dependency and verified vendor manifest differ: " + name)
    lock_version = json.loads((ROOT / "package-lock.json").read_text(encoding="utf-8"))["version"]
    if lock_version != version:
        issues.append("package-lock version differs")
    for name in ("Launcher.cs", "Installer.cs", "Uninstaller.cs"):
        if f'AssemblyVersion("{version}.0")' not in (ROOT / "setup" / name).read_text(
            encoding="utf-8"
        ):
            issues.append("Assembly version differs: " + name)
    if f'Version = "{version}"' not in (ROOT / "setup/InstallSupport.cs").read_text(
        encoding="utf-8"
    ):
        issues.append("Windows uninstall version differs")
    if f'version="{version}"' not in (ROOT / "backend/service.py").read_text(encoding="utf-8"):
        issues.append("Backend version differs")
    if issues:
        raise SystemExit("\n".join(issues))
    print(
        f"Public source checks passed: {len(paths)} files, version {version}; no model, build, local data or personal Graphify configuration included."
    )


if __name__ == "__main__":
    main()
