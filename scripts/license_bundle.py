"""Collect dependency license texts for the portable distribution."""

import importlib.metadata
import json
from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parents[1]


def license_files(target, vendor_site_packages=None):
    target.mkdir(parents=True, exist_ok=True)
    lock = json.loads((ROOT / "package-lock.json").read_text(encoding="utf-8"))
    for package, details in lock["packages"].items():
        if not package.startswith("node_modules/") or details.get("dev"):
            continue
        source = ROOT / package
        component = package.removeprefix("node_modules/").replace("/", "-").replace("@", "")
        for path in source.glob("*"):
            if path.is_file() and path.name.lower().startswith(("license", "copying", "notice")):
                shutil.copy2(path, target / f"{component}-{path.name}")
    shutil.copy2(ROOT / "docs/licenses/Roboto-OFL.txt", target / "Roboto-OFL.txt")
    vendors = (
        {
            d.metadata["Name"].lower(): d
            for d in importlib.metadata.distributions(path=[str(vendor_site_packages)])
        }
        if vendor_site_packages
        else None
    )
    for name in ("psutil", "Pillow", "wasmtime") if vendors else ("psutil", "Pillow"):
        distribution = (
            vendors[name.lower()] if vendors is not None else importlib.metadata.distribution(name)
        )
        for file in distribution.files or []:
            if "license" in str(file).lower() and distribution.locate_file(file).is_file():
                shutil.copy2(
                    distribution.locate_file(file), target / (name + "-" + Path(file).name)
                )
    shutil.copy2(ROOT / "THIRD_PARTY_NOTICES.md", target / "THIRD_PARTY_NOTICES.md")
