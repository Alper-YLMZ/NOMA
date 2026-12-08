<p align="center">
  <img src="./public/assets/noma-mark.svg" width="110" alt="NOMA logo">
</p>
<h1 align="center">NOMA</h1>
<p align="center"><strong>Local AI. Built around your hardware.</strong><br>
<sub>Neural Orchestration, Machine Adaptation</sub></p>

<p align="center">
  <a href="./CHANGELOG.md">Changelog</a> ·
  <a href="./README.fr.md">Français</a> ·
  <a href="./CONTRIBUTING.md">Contributing</a> ·
  <a href="./SECURITY.md">Security</a> ·
  <a href="https://github.com/Alper-YLMZ/NOMA/releases">Releases</a>
</p>

---

**Version 0.4.1 · Preview for Windows 10/11 x64 · [MIT](./LICENSE)**

NOMA is a local AI assistant that benchmarks models on your computer and selects one based on your hardware and the task at hand. You can also choose which models to use for each response mode.

## Features

| Feature | Description |
| --- | --- |
| Adaptive model selection | Local calibration, automatic routing and manual model selection. |
| Response modes | Automatic, Instant, Comfort, Thoughtful and In-depth. |
| Hardware monitoring | CPU and supported GPU monitoring, memory usage, available temperature readings and thermal throttling. |
| Benchmarks | Quick and extended tests, task-specific scores, performance metrics and JSON export. |
| Conversations | Local history, folders, editable AI organization suggestions, model suggested titles, search, Markdown, LaTeX and syntax highlighting. |
| Interface | Responsive chat, Century Gothic, 15 theme choices, an adaptive vector mark and controls that stay close to the composer. |
| Privacy | Local inference, no account required and no automatic telemetry. |
| Tools | Exact arithmetic, file attachments, image analysis on compatible hardware and optional web search. |
| Documents | Read the digital text of a DOCX or PDF, edit a Markdown draft locally, and export an editable DOCX or a paginated PDF. Scanned pages require OCR outside NOMA. |
| Studio | Import files or folders into a local working copy. Plan changes, review a diff per file, apply selected files and restore revisions. Reuse local, declarative extensions or export a ZIP. |

## Hardware support

- **Intel / AMD x64 CPUs:** llama.cpp CPU inference.
- **AMD / Intel GPUs:** Vulkan, depending on hardware and backend compatibility.
- **NVIDIA:** CUDA with Vulkan or CPU fallback. More hardware testing is needed.
- **ROCm / SYCL:** experimental support requiring compatible runtimes.

Windows GPU discovery uses DXGI to distinguish dedicated memory from the maximum shared memory capacity. Integrated GPU and sensor support still varies by hardware. The [hardware audit](./docs/LHM-PAWNIO-AUDIT-2026-12-05.md) covers the experimental sensor work.

## Benchmarks

NOMA records model loading time, time to first token, generation speed, total duration, memory usage and temperatures where available. The [extended benchmark](./docs/BENCHMARKS.md) includes six mechanics questions and displays each response beside the expected result.

Comparative benchmarks against Ollama and LM Studio are planned.

## Installation

Windows installers will be available under [Releases](https://github.com/Alper-YLMZ/NOMA/releases).

For source builds and calibration instructions, see the [French guide](./README.fr.md). The [project case study](./docs/PORTFOLIO.md) explains what makes NOMA different and what a short demo should show.

The installer is experimental and not Authenticode-signed. Verify the file checksums when provided and keep your antivirus enabled.

An internet connection is required for the initial downloads. Inference runs locally afterwards. Optional web search sends your query to a search engine.

## Contributing

Hardware testing, bug reports and code contributions are welcome. Testing on different CPUs, GPUs and integrated graphics would be especially helpful.

See the [contribution guidelines](./CONTRIBUTING.md) and [security policy](./SECURITY.md).

## License

[MIT](./LICENSE). Models, inference engines and dependencies retain their respective licenses.
