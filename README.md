<p align="center">
  <img src="./public/assets/noma-mark.svg" width="104" alt="NOMA logo">
</p>
<h1 align="center">NOMA</h1>
<p align="center"><strong>A local AI assistant that adapts to your Windows PC.</strong></p>
<p align="center">
  <a href="https://github.com/Alper-YLMZ/NOMA/releases/tag/v0.5.0"><strong>Download for Windows</strong></a> ·
  <a href="./README.fr.md">Français</a> ·
  <a href="./docs/BUILD.md">Build from source</a> ·
  <a href="./CHANGELOG.md">Changelog</a>
</p>
<p align="center">
  <a href="https://github.com/Alper-YLMZ/NOMA/actions/workflows/ci.yml"><img src="https://github.com/Alper-YLMZ/NOMA/actions/workflows/ci.yml/badge.svg?branch=main" alt="Build and tests"></a>
  <a href="./LICENSE">MIT license</a> · Windows 10/11 x64 · Preview
</p>

NOMA measures compatible models on your computer, then adjusts which model and response mode it uses for each task. On the same laptop, a quick rewrite can use a lighter model while a mechanics question can use a more capable one. You can try alternatives for each mode and return to the calibrated recommendations at any time.

<p align="center">
  <img src="./docs/images/noma-chat-0.5.0.jpg" width="960" alt="NOMA 0.5.0 in the Iris theme, answering a mechanics question with a rendered equation and the selected response mode">
</p>

## Get started

1. Download `NOMA-Setup.exe` and `SHA256SUMS.txt` from the [Windows preview](https://github.com/Alper-YLMZ/NOMA/releases/tag/v0.5.0).
2. Verify the setup hash, install and run the first-launch calibration. Internet access is needed for the initial engine and model downloads.
3. Use **Automatic** in chat. Check **Settings → Calibration and benchmarks** to see how compatible models performed on your computer.

Run `Get-FileHash .\NOMA-Setup.exe -Algorithm SHA256` in PowerShell and compare the result with `SHA256SUMS.txt`. The preview installer is unsigned.

## What you can do

| Workflow | In NOMA |
| --- | --- |
| Calibrate and chat | Compare models on your machine, see the automatic selection, and override choices per response mode. Conversation history, folders, Markdown and LaTeX stay local. |
| Work with files | Read text from PDF and Word, draft locally, and export an editable DOCX or a paginated PDF. Scanned PDFs require OCR beforehand. |
| Review code | Import a working copy into Studio, plan a change, review each diff, apply selected files and restore revisions. Studio does not execute proposed changes. |
| Watch performance | See available memory, temperatures, first-token latency and generation speed. NOMA can slow down or pause when supported temperature readings cross the configured limits. |

[Documents, Studio and optional Web search](./docs/WORKSPACES.md) · [Local API](./docs/API.md)

## Compatibility and privacy

The Windows preview supports Intel and AMD x64 CPU inference. GPU acceleration uses CUDA on supported NVIDIA configurations and Vulkan on compatible hardware. NOMA can fall back to CPU. GPU and sensor coverage varies by driver and machine, and Windows ARM, macOS and Linux packages are unavailable in this preview. [Hardware details](./README.fr.md#moteurs-et-matériel)

Local inference works offline once models are downloaded. NOMA requires no account and sends no automatic telemetry. When you enable Web search, the question is sent to search providers. [Security policy](./SECURITY.md)

## Measure and contribute

The open benchmark protocol separates answer accuracy, model loading time, time to first token, generation speed and memory use. Cross-hardware results and comparisons are still being collected. To contribute, run the extended benchmark on your Windows PC and review the export before attaching it to a benchmark issue.

- [Benchmark protocol](./docs/BENCHMARKS.md)
- [Report a benchmark or bug](https://github.com/Alper-YLMZ/NOMA/issues/new/choose)
- [Build, test and package NOMA](./docs/BUILD.md)
- [Architecture](./docs/ARCHITECTURE.md) and [contribution guide](./CONTRIBUTING.md)

NOMA is licensed under [MIT](./LICENSE). Model weights, inference engines and dependencies retain their respective licenses. [Third-party notices](./THIRD_PARTY_NOTICES.md)
