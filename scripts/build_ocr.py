"""Build the local Windows recognition helper using .NET Framework and Windows metadata."""

import os
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]


def build_ocr(target):
    framework = Path(os.environ["SystemRoot"]) / "Microsoft.NET/Framework64/v4.0.30319"
    windows = Path(os.environ["SystemRoot"]) / "System32/WinMetadata"
    libs = [framework / name for name in (
        "System.Runtime.dll",
    )]
    libs += [windows / name for name in (
        "Windows.Foundation.winmd", "Windows.Globalization.winmd", "Windows.Media.winmd",
        "Windows.Graphics.winmd", "Windows.Storage.winmd",
    )]
    target.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run([
        str(framework/"csc.exe"), "/nologo", "/target:exe", "/platform:x64", "/optimize+",
        *("/reference:"+str(path) for path in libs),
        "/out:"+str(target), str(ROOT/"setup/LocalOcr.cs"),
    ], check=True, cwd=ROOT)


if __name__ == "__main__":
    build_ocr(ROOT/"build/ocr/Noma.Ocr.exe")
