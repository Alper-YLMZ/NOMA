# Build and release

## Prerequisites

- Windows 10 or 11 x64 for the desktop app and installer. The embedded desktop window uses Microsoft Edge WebView2 Evergreen. If it is unavailable you can open the same local UI in your browser. [Microsoft distribution guide](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution)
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

Windows icon exports use the common ribbon vector at 16, 20, 24, 32, 40, 48, 64, 128 and 256 pixels. The launcher and the shortcuts share the same application identity. [Microsoft icon construction guidance](https://learn.microsoft.com/en-us/windows/apps/design/iconography/app-icon-construction)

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

Run `npm run build` before `npm run test:sites`. GitHub Actions also checks the Python service and frontend on Linux. The Windows runner verifies the installer update rollback, including retired web assets. Windows setup layout checks exercise both first installation and update screens in English and French at four simulated display scales.

For a browser check, build the client and run `node scripts/test_language_ui.mjs` with Edge and the optional Playwright package available to Node. It starts the local service in a temporary data directory, switches languages during setup, restarts the service and checks the saved preference. The later workspace checks simulate a calibrated profile to avoid downloading models. Set `NOMA_UI_SCREENSHOTS` to an output directory to keep screenshots. To test a packaged build, set `NOMA_TEST_PYTHON` and `NOMA_TEST_ENTRY` to its absolute paths for `runtime/python.exe` and `app/noma.py`.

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

### Verify the installer on Windows

Run these commands from a disposable checkout under a standard Windows account. The checks use a unique new test folder and a temporary Start menu entry. The second command removes only the fixture data in its own test installation. To exercise migration, add `-PreviousSetupPath` with the path to a verified older NOMA installer.

```powershell
$version = (Get-Content -Raw package.json | ConvertFrom-Json).version
$setup = "release/v$version/NOMA-Setup.exe"
.\scripts\check_windows_release.ps1 -SetupPath $setup
.\scripts\check_windows_release.ps1 -SetupPath $setup -PurgeData
```

For a dependency review, use an isolated Python environment with `pip-audit==2.10.1` and run `python scripts/audit_python.py` and `npm audit`. The Python check reports the upstream ImageMath advisory and verifies exclusion of the affected component from the pinned Windows wheel. [Scope and source environment](../SECURITY.md#traitement-des-images-dans-la-083).

The local build produces an unsigned installer. The SHA-256 manifest verifies the downloaded bytes. An Authenticode publisher identity requires a maintainer-controlled code-signing certificate and timestamp, followed by another installation test on the signed binary. Private signing material belongs outside the source tree. Windows security protections should stay enabled during testing and installation.

## Public releases

Maintainers add `docs/releases/v<version>.md` with the release notes for the version declared in `package.json`. After review, merge the release with the exact commit subject `Release NOMA v<version>` or run the Checks workflow on the official repository’s `main` branch with the `publish` input enabled. The release job waits for the test matrix and dependency audit, builds the Windows distribution, and tests installation and removal in an isolated folder. It publishes the setup, portable ZIP, reviewed sources and hashes as a GitHub prerelease tied to the checked commit. An already published tag is skipped.

For install or compatibility reports, use the [GitHub issue forms](https://github.com/Alper-YLMZ/NOMA/issues/new/choose).
