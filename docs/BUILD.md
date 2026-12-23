# Build and release

## Prerequisites

- Windows 10 or 11 x64 for the desktop app and installer.
- Python 3.13 and Node.js 22 with npm for development.
- The Windows .NET Framework C# compiler for the launcher and installer. Packaging checks vendor downloads against pinned SHA-256 values.

Clone the [official repository](https://github.com/Alper-YLMZ/NOMA) and run these commands from its root in PowerShell.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
npm ci --ignore-scripts
python scripts/prepare_studio.py
npm run build
.\.venv\Scripts\python.exe noma.py --data-dir validation/dev
```

The test instance opens its local interface in a browser window. First-run calibration downloads the inference runtime and selected models. The automated test suite runs without model weights.

## Try the Windows portable edition

1. Download `NOMA-V1-Windows-x64.zip` and `SHA256SUMS.txt` from the same [GitHub release](https://github.com/Alper-YLMZ/NOMA/releases). In PowerShell, run `Get-FileHash .\NOMA-V1-Windows-x64.zip -Algorithm SHA256` in the download folder. Compare the hash with the ZIP’s line in `SHA256SUMS.txt`; do not proceed if they differ.
2. Extract the entire ZIP. In the extracted `NOMA` folder, open `NOMA.exe`. Keep the other extracted files next to it rather than copying the executable by itself.
3. Choose Quick calibration (**Rapide · préparer la discussion**). The first calibration needs internet access to download the runtime and selected models.
4. When calibration finishes, start a conversation in **Automatic** (**Automatique**) and send a short question to get your first local reply.

By default, the portable launcher stores its data in the `data` folder next to `NOMA.exe`. When updating the portable edition, close NOMA, back up the `data` folder, extract the new ZIP into a fresh directory, and copy only the backed-up `data` folder into the new `NOMA` folder to avoid keeping files from the old program.

## Run the checks

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -p "test_*.py"
.\.venv\Scripts\python.exe -m ruff check backend noma.py scripts tests
.\.venv\Scripts\python.exe scripts/check_release.py
npm run format:check
npm run test:ui
npm run test:sites
.\scripts\test_windows.ps1
```

Run `npm run build` before `npm run test:sites`. GitHub Actions also checks the Python service and frontend on Linux. The Windows runner verifies the installer update rollback.

## Build the Windows distribution

```powershell
.\.venv\Scripts\python.exe scripts/build_windows.py
```

The files are written to `release/v<version>/`, where the version comes from `package.json`.

| File | Purpose |
| --- | --- |
| `NOMA-Setup.exe` | Per-user installer with a registered uninstaller |
| `NOMA-V1-Windows-x64.zip` | Portable Windows distribution |
| `SHA256SUMS.txt` | SHA-256 for the installer and portable ZIP |

Use `--destination` with a fresh directory to rebuild the same version. The setup includes the Python runtime and downloads models during calibration. To export the reviewed source allowlist separately, run `python scripts/package_source.py`.

## Windows publisher signature

The local build produces an unsigned installer. The SHA-256 manifest verifies the downloaded bytes. An Authenticode publisher identity requires a maintainer-controlled code-signing certificate and timestamp, followed by another installation test on the signed binary. Private signing material belongs outside the source tree. Windows security protections should stay enabled during testing and installation.

## Public releases

Maintainers add `docs/releases/v<version>.md` with the release notes for the version declared in `package.json`. After review, merge the release with the exact commit subject `Release NOMA v<version>` or run the Checks workflow on the official repository’s `main` branch with the `publish` input enabled. The release job waits for the test matrix and dependency audit, builds the Windows distribution, and tests installation and removal in an isolated folder. It publishes the setup, portable ZIP, reviewed sources and hashes as a GitHub prerelease tied to the checked commit. An already published tag is skipped.

For install or compatibility reports, use the [GitHub issue forms](https://github.com/Alper-YLMZ/NOMA/issues/new/choose).
