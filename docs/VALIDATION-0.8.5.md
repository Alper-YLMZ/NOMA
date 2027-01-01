# NOMA 0.8.5 · Windows validation

These results describe the local release candidate. GitHub Actions rebuilds the public packages from the release commit and runs its own checks. Verify public downloads against the checksums attached to the [release](https://github.com/Alper-YLMZ/NOMA/releases/tag/v0.8.5).

| Area | Local result |
| --- | --- |
| Python | 174 tests passed, including language persistence, rejected requests and preservation of user text. |
| Client | 38 UI tests and 4 worker tests passed. The production build and formatting checks passed. |
| Windows installer | 22,641 assertions passed on 320 English and French views. These covered five window sizes, four simulated display scales, four steps and both install and update paths. |
| Windows integration | A fresh installation and an upgrade from a local 0.8.4 build passed in separate temporary directories. The upgrade kept the language preference, sample chat, Studio project and model fixture. Both uninstall options were checked. |
| Edge with the packaged service | The language choice survived a restart. Changing languages kept the selected theme, unsaved profile fields, calibration method and chat draft. The test visited all settings sections, writing tools, images and Studio. |

## Scope and reproducibility

The browser test uses a real local service and a fresh profile. After checking setup and the calibration controls, it simulates a calibrated profile to exercise the other screens without downloading weights. The README shows example content in the actual 0.8.5 interface. The example conversation is not a scored model response.

These checks do not establish English answer quality, compare inference speed or validate every physical display, GPU or sensor. Existing text, benchmark inputs, code, command output and third-party errors can appear in their original language.

See [Build and test](BUILD.md) for the automated checks, including `scripts/test_language_ui.mjs`. For a field test, [share a laptop calibration result](https://github.com/Alper-YLMZ/NOMA/issues/16) without personal paths, conversations or API keys.
