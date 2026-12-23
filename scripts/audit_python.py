"""Audit every pinned Python package and verify any distribution-specific exclusions."""

import json
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]


def verify_excluded_extension():
    """Run the real extractor on the pinned Windows wheel, even on Linux CI."""
    from build_transparent import ARTIFACTS, archive_bytes, extract
    from image_boundary import check_image_modules

    name = "pillow-13.0.0.whl"
    content = archive_bytes(name, ARTIFACTS[name])
    with tempfile.TemporaryDirectory() as folder:
        root = Path(folder)
        extract(content, root, pillow=True)
        check_image_modules(path.relative_to(root) for path in root.rglob("*"))
    for source in (ROOT / "backend").rglob("*.py"):
        if "imagemath" in source.read_text(encoding="utf-8").lower():
            raise ValueError(f"ImageMath referenced by {source.name}. Review required.")


def assess(report, status, verify):
    entries = report["dependencies"]
    expected = {
        line.lower()
        for filename in ("requirements.txt", "requirements-dev.txt")
        for line in (ROOT / filename).read_text(encoding="utf-8").splitlines()
        if line.strip() and not line.startswith(("#", "-r "))
    }
    audited = {item["name"].lower() + "==" + item["version"] for item in entries}
    if not expected or audited != expected or any("skip_reason" in item for item in entries):
        raise ValueError("Incomplete dependency audit")
    findings = [(item, issue) for item in entries for issue in item["vulns"]]
    if status != int(bool(findings)):
        raise ValueError("Unexpected pip-audit status")
    for item, issue in findings:
        ids = {issue["id"], *issue.get("aliases", [])}
        print(item["name"], item["version"], issue["id"], "fixes", issue["fix_versions"])
        if (item["name"].lower() != "pillow" or item["version"] != "13.0.0"
                or ids != {"CVE-2026-137940", "GHSA-rr9w-vmjp-9cg9"} or issue["fix_versions"]):
            raise ValueError("Unresolved dependency finding. Review and update before release.")
        verify()
        print("::warning::CVE-2026-137940 affects the full development wheel. "
              "Confirmed ImageMath is excluded from the Windows distribution. See SECURITY.md.")


def main():
    audit = subprocess.run([
        sys.executable, "-m", "pip_audit", "--disable-pip", "--no-deps",
        "-r", "requirements.txt", "-r", "requirements-dev.txt",
        "-f", "json", "--aliases", "on", "--desc", "off",
    ], cwd=ROOT, stdout=subprocess.PIPE, text=True, timeout=180)
    assess(json.loads(audit.stdout), audit.returncode, verify_excluded_extension)


if __name__ == "__main__":
    main()
