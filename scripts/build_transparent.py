"""Package readable sources with verified, unmodified vendor runtime binaries."""

import hashlib
import io
import json
from pathlib import Path
import shutil
import subprocess
import urllib.request
import zipfile
import argparse

from image_boundary import check_image_modules, is_image_math
from package_source import source_files

ROOT = Path(__file__).resolve().parents[1]
ARTIFACTS = {
    "python-3.15.2-wasi_sdk-33.zip": dict(
        url="https://github.com/brettcannon/cpython-wasi-build/releases/download/v3.15.2/python-3.15.2-wasi_sdk-33.zip",
        sha256="b8a63559c56760bbdc310dedb74fd69d10bcbafae26b705bea0ad353ad256888",
    ),
    "wasmtime-51.0.0.whl": dict(
        url="https://files.pythonhosted.org/packages/8c/77/4ab35eab43a4c333c19b41c6150335444b95cb45069959e3ea73b3b6ad7b/wasmtime-51.0.0-py3-none-win_amd64.whl",
        sha256="ee0f1c5da515e1b8caaeb755102421a610704777830771d06290fb1e37a9cc49",
    ),
    "python-3.13.17.zip": dict(
        url="https://www.python.org/ftp/python/3.13.17/python-3.13.17-embeddable-amd64.zip",
        sha256="0ba1ee4bfcbdc3a559d27e2e9ce76d04a7839947a23f46375872c755c0d463b8",
    ),
    "psutil-7.2.2.whl": dict(
        url="https://files.pythonhosted.org/packages/b4/90/e2159492b5426be0c1fef7acba807a03511f97c5f86b3caeda6ad92351a7/psutil-7.2.2-cp37-abi3-win_amd64.whl",
        sha256="eb7e81434c8d223ec4a219b5fc1c47d0417b12be7ea866e24fb5ad6e84b3d988",
    ),
    "pillow-13.0.0.whl": dict(
        url="https://files.pythonhosted.org/packages/d7/ed/1b16fb66a37e1b9e41370b93b2c614c7da761a5b2a41dc333f7af4639962/pillow-13.0.0-cp313-cp313-win_amd64.whl",
        sha256="9dda0788a9932776a75d8bcc020076edc308ce2508b51f6739a45e3158b3fc42",
    ),
}


def archive_bytes(name, spec):
    cache = ROOT / "build/verified-vendors" / name
    cache.parent.mkdir(parents=True, exist_ok=True)
    if cache.exists():
        content = cache.read_bytes()
    else:
        with urllib.request.urlopen(spec["url"], timeout=40) as response:
            content = response.read()
    if hashlib.sha256(content).hexdigest() != spec["sha256"]:
        raise ValueError("Empreinte invalide : " + name)
    if not cache.exists():
        cache.write_bytes(content)
    print("VERIFIED", name, len(content), flush=True)
    return content


def extract(content, target, *, pillow=False):
    target = target.resolve()
    target.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(io.BytesIO(content)) as archive:
        for item in archive.infolist():
            if not (target / item.filename).resolve().is_relative_to(target):
                raise ValueError("Chemin interdit dans une archive")
        # Select members from the original, hash-verified wheel. Do not patch
        # binaries or remove the upstream license and provenance information.
        members = [member for member in archive.infolist()
                   if not pillow or not is_image_math(member.filename)]
        if pillow:
            check_image_modules(member.filename for member in members)
        archive.extractall(target, members=members)


def main(destination=None):
    version = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]
    destination = Path(destination).resolve() if destination else ROOT / "release" / f"v{version}"
    app = destination / "NOMA"
    if app.exists():
        raise SystemExit(
            "La distribution transparente existe déjà ; utilisez un nouveau dossier de version."
        )
    subprocess.run(["npm.cmd", "run", "build"], cwd=ROOT, check=True)
    app.mkdir(parents=True)
    runtime = app / "runtime"
    for name, spec in ARTIFACTS.items():
        extract(
            archive_bytes(name, spec),
            app / "app/studio-python" if "wasi_sdk" in name else runtime if name.endswith(".zip") else runtime / "Lib/site-packages",
            pillow=name.startswith("pillow-"),
        )
    (runtime / "python313._pth").write_text(
        "python313.zip\n.\nLib/site-packages\n../app\n", encoding="utf-8"
    )
    sources = app / "app"
    from build_ocr import build_ocr
    build_ocr(sources / "Noma.Ocr.exe")
    sources.mkdir(exist_ok=True)
    shutil.copy2(ROOT / "noma.py", sources / "noma.py")
    shutil.copytree(
        ROOT / "backend", sources / "backend", ignore=shutil.ignore_patterns("__pycache__", "*.pyc")
    )
    shutil.copytree(ROOT / "dist/client", sources / "dist/client")
    for name in (
        "README.md",
        "README.fr.md",
        "LICENSE",
        "THIRD_PARTY_NOTICES.md",
        "CONTRIBUTING.md",
        "SECURITY.md",
        "CODE_OF_CONDUCT.md",
        "CHANGELOG.md",
    ):
        shutil.copy2(ROOT / name, app / name)
    for path in source_files():
        relative = path.relative_to(ROOT)
        if relative.parts[0] == "docs" or relative.as_posix() == "benchmarks/results/desktop-0.6.0.csv":
            target = app / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(path, target)
    shutil.copytree(ROOT / "public/assets", app / "public/assets", ignore=shutil.ignore_patterns("noma-mark-*.png"))
    from license_bundle import license_files

    license_files(app / "licenses", runtime / "Lib/site-packages")
    compiler = Path(r"C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe")
    common = [
        str(compiler),
        "/nologo",
        "/codepage:65001",
        "/target:winexe",
        "/platform:anycpu",
        "/win32icon:" + str(ROOT / "public/assets/noma.ico"),
        "/win32manifest:" + str(ROOT / "setup/app.manifest"),
        "/reference:System.Windows.Forms.dll",
    ]
    sdk = dict(url="https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.4370.26/microsoft.web.webview2.1.0.4370.26.nupkg",
               sha256="1c0dacac84b70109b3fd42f90c53a0ba942abc3a87590d7a4e0ccd86e4a06cf4")
    with zipfile.ZipFile(io.BytesIO(archive_bytes("webview2-1.0.4370.26.nupkg",sdk))) as package:
        for lib in ("Core","WinForms"):
            name = "Microsoft.Web.WebView2." + lib + ".dll"
            (app/name).write_bytes(package.read("lib/net462/"+name))
        (app/"WebView2Loader.dll").write_bytes(package.read("runtimes/win-x64/native/WebView2Loader.dll"))
        (app/"licenses"/"WebView2-SDK.txt").write_bytes(package.read("LICENSE.txt"))
    (app/"vendor-manifest.json").write_text(json.dumps({**ARTIFACTS,"webview2-1.0.4370.26.nupkg":sdk},indent=2),encoding="utf-8")
    subprocess.run(
        common + ["/platform:x64","/reference:System.Drawing.dll","/reference:System.Web.Extensions.dll",
                  "/reference:"+str(app/"Microsoft.Web.WebView2.Core.dll"),
                  "/reference:"+str(app/"Microsoft.Web.WebView2.WinForms.dll"),
                  "/out:" + str(app / "NOMA.exe"), str(ROOT / "setup/Launcher.cs"),
                  str(ROOT / "setup/DesktopWindow.cs"), str(ROOT / "setup/UiLanguage.cs")],
        cwd=ROOT,check=True)
    subprocess.run(
        common
        + [
            "/out:" + str(app / "Uninstall.exe"),
            "/reference:System.Drawing.dll",
            "/reference:System.Web.Extensions.dll",
            str(ROOT / "setup/Uninstaller.cs"),
            str(ROOT / "setup/InstallSupport.cs"),
            str(ROOT / "setup/UiLanguage.cs"),
        ],
        cwd=ROOT,
        check=True,
    )
    portable = destination / "NOMA-V1-Windows-x64.zip"
    with zipfile.ZipFile(portable, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
        for file in sorted(app.rglob("*")):
            if file.is_file():
                archive.write(file, file.relative_to(destination))
    with zipfile.ZipFile(portable) as package:
        check_image_modules(package.namelist())
    hash_path = destination / "payload.sha256"
    hash_path.write_text(hashlib.sha256(portable.read_bytes()).hexdigest(), encoding="ascii")
    subprocess.run(
        common
        + [
            "/out:" + str(destination / "NOMA-Setup.exe"),
            "/reference:System.Drawing.dll",
            "/reference:System.IO.Compression.dll",
            "/reference:System.IO.Compression.FileSystem.dll",
            "/reference:System.Web.Extensions.dll",
            "/resource:" + str(portable) + ",NomaPayload",
            "/resource:" + str(hash_path) + ",NomaPayloadHash",
            "/resource:" + str(ROOT / "public/assets/noma-mark.png") + ",NomaMark",
            str(ROOT / "setup/Installer.cs"),
            str(ROOT / "setup/SetupView.cs"),
            str(ROOT / "setup/InstallSupport.cs"),
            str(ROOT / "setup/UiLanguage.cs"),
        ],
        cwd=ROOT,
        check=True,
    )
    hashes = {
        file.name: {
            "bytes": file.stat().st_size,
            "sha256": hashlib.sha256(file.read_bytes()).hexdigest(),
        }
        for file in (
            portable,
            destination / "NOMA-Setup.exe",
            app / "NOMA.exe",
            app / "Uninstall.exe",
        )
    }
    (destination / "checksums.json").write_text(json.dumps(hashes, indent=2), encoding="utf-8")
    (destination / "SHA256SUMS.txt").write_text(
        "".join(f"{hashes[file.name]['sha256']}  {file.name}\n"
                for file in (destination / "NOMA-Setup.exe", portable)),
        encoding="ascii",
    )
    print(json.dumps(hashes, indent=2), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Build the verified NOMA Windows distribution")
    parser.add_argument("--destination", type=Path)
    main(parser.parse_args().destination)
