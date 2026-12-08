"""Collect dependency license texts for the portable distribution."""

import importlib.metadata
from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parents[1]


def license_files(target, vendor_site_packages=None):
    target.mkdir(parents=True, exist_ok=True)
    for package in (
        "react",
        "react-dom",
        "@phosphor-icons/react",
        "marked",
        "dompurify",
        "highlight.js",
        "katex",
    ):
        source = ROOT / "node_modules" / package
        for path in source.glob("*"):
            if path.is_file() and path.name.lower().startswith(("license", "copying", "notice")):
                shutil.copy2(
                    path, target / (package.replace("/", "-").replace("@", "") + "-" + path.name)
                )
    vendors = (
        {
            d.metadata["Name"].lower(): d
            for d in importlib.metadata.distributions(path=[str(vendor_site_packages)])
        }
        if vendor_site_packages
        else None
    )
    for name in ("psutil", "Pillow"):
        distribution = (
            vendors[name.lower()] if vendors is not None else importlib.metadata.distribution(name)
        )
        for file in distribution.files or []:
            if "license" in str(file).lower() and distribution.locate_file(file).is_file():
                shutil.copy2(
                    distribution.locate_file(file), target / (name + "-" + Path(file).name)
                )
    shutil.copy2(ROOT / "THIRD_PARTY_NOTICES.md", target / "THIRD_PARTY_NOTICES.md")
