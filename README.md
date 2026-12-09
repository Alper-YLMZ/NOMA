<p align="center"><img src="public/assets/noma-mark.svg" width="88" alt=""></p>
<h1 align="center">NOMA</h1>
<p align="center"><strong>A local AI assistant calibrated to your Windows PC.</strong></p>
<p align="center">
  <a href="https://github.com/Alper-YLMZ/NOMA/releases/download/v0.6.0/NOMA-Setup.exe"><strong>Download for Windows x64</strong></a> ·
  <a href="https://github.com/Alper-YLMZ/NOMA/releases/tag/v0.6.0">Portable edition &amp; checksums</a> ·
  <a href="./README.fr.md">Français</a>
</p>

NOMA runs language models on your own computer. At first launch it measures how compatible models answer real questions. Those results guide the choice of model for each conversation, from a quick clarification to a mechanics problem. Once the engine and selected models are downloaded, chat and Studio work offline.

![NOMA Studio showing a Python unit test and the project’s permission controls](docs/images/noma-studio-0.6.0.webp)

## First launch

1. Download the installer and `SHA256SUMS.txt` from the [0.6.0 release](https://github.com/Alper-YLMZ/NOMA/releases/tag/v0.6.0). Run `Get-FileHash .\NOMA-Setup.exe -Algorithm SHA256` in PowerShell and compare the value. The installer is unsigned.
2. Install NOMA, choose a theme, then start calibration. **Quick** prepares a smaller selection. **Full** shows the estimated download and tests every model and engine your PC can accommodate.
3. Start a conversation in **Automatic**. Open Settings to see measured performance, try a compatible alternative for a response level, or restore the recommendations.

Using the ZIP instead? See the [Windows portable edition checklist](docs/BUILD.md#try-the-windows-portable-edition).

## Inside NOMA

| Workspace | What you can do |
| --- | --- |
| Assistant | Chat with local models, organize conversations in folders, read formatted code and math, and attach photos with a compatible vision model. Optional Web search sends the question to search providers. |
| Documents | Read text from PDF and Word files, prepare a draft and export an editable DOCX or a paginated PDF. Scanned pages require OCR beforehand. |
| Studio | Import a working copy, inspect diffs, run isolated Python and JavaScript tests, build TypeScript modules and restore revisions. Extended access adds independent model review before execution. |
| Performance | Compare answer accuracy, loading time, first visible token and generation speed. View available temperature readings and how the engine reacts under load. |

## Measured on one desktop

A Ryzen 7 5800X with a Radeon RX 6700 XT completed **780 generations across 13 models**, using CPU and Vulkan. Calibration selected a 2B model for Instant, a 9B model for Comfort and a 4B model for the two reasoning levels. A laptop with shared graphics memory can produce different recommendations. The report includes the questions, scores, timings and limits of the comparison. [Validation report](docs/VALIDATION-0.6.md) · [52 benchmark results (CSV)](benchmarks/results/desktop-0.6.0.csv)

The Windows x64 preview includes CPU inference and compatible GPU backends. Sensor and driver coverage varies. This release was tested on Windows 10 with an AMD GPU. Windows 11 laptops, NVIDIA and Intel hardware need additional field testing. NOMA requires no account and sends no automatic telemetry.

## Documentation and contributions

[Build from source](docs/BUILD.md) · [Studio and Documents](docs/WORKSPACES.md) · [Local API](docs/API.md) · [Architecture](docs/ARCHITECTURE.md) · [Changelog](CHANGELOG.md)

To share results from another PC, run the benchmark, review the exported data, then open a [benchmark report](https://github.com/Alper-YLMZ/NOMA/issues/new/choose). For code changes and security reports, see the [contribution guide](CONTRIBUTING.md) and [security policy](SECURITY.md).

NOMA is released under the [MIT license](LICENSE). Models, engines and bundled dependencies retain their respective licenses. [Third-party notices](THIRD_PARTY_NOTICES.md)
