<p align="center"><img src="public/assets/noma-mark.svg" width="82" alt=""></p>
<h1 align="center">NOMA</h1>
<p align="center"><strong>Local AI that chooses a model based on how it runs on your PC.</strong></p>
<p align="center">
  <a href="https://github.com/Alper-YLMZ/NOMA/releases/download/v0.8.3/NOMA-Setup.exe"><strong>Download for Windows x64</strong></a> ·
  <a href="https://github.com/Alper-YLMZ/NOMA/releases/tag/v0.8.3">Portable ZIP &amp; checksums</a> ·
  <a href="#contribute">Contribute</a> ·
  <a href="./README.fr.md">Français</a>
</p>

**Windows 10 and 11 · Preview 0.8.3 · French interface · MIT**

Ask for help with maths and NOMA asks for the exercise. Give it a mass and an acceleration and it can switch to a reasoning model. During calibration NOMA measures compatible models on your hardware, then uses those results to balance response time and accuracy. You can also pick one of four levels yourself.

![A local conversation in NOMA 0.8.3 switching from a quick clarification to a worked mechanics calculation](docs/images/noma-chat-0.8.3.png)

Chat and Studio run locally after the first downloads. No account is required. Web search is optional and sends your query to search providers. No automatic telemetry.

<details>
<summary>See the new Windows installer and reasoning menu</summary>

<p>
  <img src="docs/images/noma-setup-0.8.3.png" width="53%" alt="Windows installer for a first-time user">
  <img src="docs/images/noma-reasoning-0.8.3.png" width="41%" alt="Automatic and four manual reasoning levels">
</p>

Setup detects a registered installation. Keep the existing directory to retain your chats, models and projects. In chat, use the arrow keys to explore the levels and Escape to close the menu without changing your draft.

</details>

## First launch

1. Download the installer and `SHA256SUMS.txt` from the [0.8.3 release](https://github.com/Alper-YLMZ/NOMA/releases/tag/v0.8.3). Run `Get-FileHash .\NOMA-Setup.exe -Algorithm SHA256` in PowerShell and compare the value. The installer is unsigned.
2. Install NOMA, choose a theme, then start calibration. **Quick** prepares a smaller selection. **Full** shows the estimated download and tests every model and engine your PC can accommodate.
3. Start a conversation in **Automatic**. Open Settings to see measured performance, try a compatible alternative for a response level, or restore the recommendations.

Using the ZIP instead? See the [Windows portable edition checklist](docs/BUILD.md#try-the-windows-portable-edition).

## Inside NOMA

| Workspace | What you can do |
| --- | --- |
| Assistant | Chat with local models, organize conversations in folders, read formatted code and math, and attach photos with a compatible vision model. Optional Web search sends the question to search providers. |
| Writing | Choose the document’s font, size and alignment. Draft with NOMA or review and apply a rewrite of the selected passage. Export to DOCX or PDF and extract text from existing files. |
| Studio | Start a new project from a conversation or import a working copy. Inspect diffs, run isolated Python and JavaScript tests, build TypeScript modules and restore revisions. Extended access adds independent model review before execution. |
| Performance | Compare answer accuracy, loading time, first visible token and generation speed. View available temperature readings and how the engine reacts under load. |

[What changed and what was tested in 0.8.3](docs/VALIDATION-0.8.3.md) · [Release notes](docs/releases/v0.8.3.md)

## Earlier benchmark on one desktop (0.6.0)

A Ryzen 7 5800X with a Radeon RX 6700 XT completed **780 generations across 13 models**, using CPU and Vulkan. Calibration selected a 2B model for Instant, a 9B model for Comfort and a 4B model for the two reasoning levels. A laptop with shared graphics memory can produce different recommendations. The report includes the questions, scores, timings and limits of the comparison. [Validation report](docs/VALIDATION-0.6.md) · [52 benchmark results (CSV)](benchmarks/results/desktop-0.6.0.csv)

The Windows x64 preview includes CPU inference and compatible GPU backends. Sensor and driver coverage varies. This release was tested on Windows 10 with an AMD GPU. Windows 11 laptops, NVIDIA and Intel hardware need additional field testing. NOMA requires no account and sends no automatic telemetry.

## Contribute

- **Test on a laptop.** [Share a Quick calibration result](https://github.com/Alper-YLMZ/NOMA/issues/16), especially with integrated graphics. A short report is useful even if calibration stops. Keep chats, keys and personal paths private.
- **Open a first pull request.** Pick an [open starter task](https://github.com/Alper-YLMZ/NOMA/labels/good%20first%20issue). English and French are both welcome. You can run the test suites without any model weights.
- **Work on Studio.** Help [validate generated games](https://github.com/Alper-YLMZ/NOMA/issues/19) or explore the [technical issues](https://github.com/Alper-YLMZ/NOMA/labels/help%20wanted).

[Contributing](CONTRIBUTING.md) · [Build and test](docs/BUILD.md) · [Security](SECURITY.md) · [Studio and Documents](docs/WORKSPACES.md) · [Local API](docs/API.md) · [Architecture](docs/ARCHITECTURE.md) · [Release history](CHANGELOG.md)

NOMA is released under the [MIT license](LICENSE). Models, engines and bundled dependencies retain their respective licenses. [Third-party notices](THIRD_PARTY_NOTICES.md)
