<p align="center"><img src="public/assets/noma-mark.svg" width="82" alt=""></p>
<h1 align="center">NOMA</h1>
<p align="center"><strong>Local AI that chooses models based on how they run on your PC.</strong></p>
<p align="center">
  <a href="https://github.com/Alper-YLMZ/NOMA/releases/download/v0.8.5/NOMA-Setup.exe"><strong>Download for Windows x64</strong></a> ·
  <a href="https://github.com/Alper-YLMZ/NOMA/releases/tag/v0.8.5">Portable ZIP and checksums</a> ·
  <a href="#contribute">Contribute</a> ·
  <a href="./README.fr.md">Français</a>
</p>
<p align="center"><sub>Windows 10 and 11 x64 · Preview 0.8.5 · English and French · MIT</sub></p>

NOMA runs short tests on your computer, then uses measured speed and answer accuracy to choose a model for each request. You can also pick a reasoning level yourself.

![NOMA 0.8.5 in English showing a sample chat with a typeset formula comparing the force needed for two wrench lengths.](docs/images/noma-chat-0.8.5-en.png)

*Example conversation in the Windows app. [See the reasoning menu](docs/images/noma-modes-0.8.5-en.png).*

## Get started

1. **Install NOMA.** Download `NOMA-Setup.exe` and `SHA256SUMS.txt` from the [0.8.5 release](https://github.com/Alper-YLMZ/NOMA/releases/tag/v0.8.5). The installer is unsigned. Compare the output of `Get-FileHash .\NOMA-Setup.exe -Algorithm SHA256` with the published checksum. If you're updating, keep your existing installation folder.
2. **Choose a language.** Select English or French on the first screen. NOMA follows your Windows display language, using English unless Windows is in French. You can switch later under **Settings → General** without losing your draft.
3. **Calibrate your PC.** Choose **Quick** for a smaller set of models or **Full** to see a download estimate and compare compatible models and engines. The initial downloads require an internet connection.

After setup, chat and Studio run locally without an account or automatic telemetry. If you enable Web search, your query goes to search providers.

<details>
<summary>See the Windows installer and language settings</summary>

![NOMA installer with a language picker on the welcome screen](docs/images/noma-setup-0.8.5-en.png)

![General settings and interface language in NOMA](docs/images/noma-settings-0.8.5-en.png)

</details>

Using the ZIP instead? See the [Windows portable edition checklist](docs/BUILD.md#try-the-windows-portable-edition).

## Inside NOMA

| Workspace | What you can do |
| --- | --- |
| Assistant | Chat with local models, organize conversations in folders, read formatted code and math, and attach photos with a compatible vision model. |
| Writing | Choose the document’s font, size and alignment. Draft with NOMA or review and apply a rewrite of the selected passage. Export to DOCX or PDF and extract text from existing files. |
| Studio | Start a new project from a conversation or import a working copy. Inspect diffs, run isolated Python and JavaScript tests, build TypeScript modules and restore revisions. Extended access adds independent model review before execution. |
| Performance | Compare answer accuracy, loading time, first visible token and generation speed. View available temperature readings and how the engine reacts under load. |

<details>
<summary>Explore Studio with a sample Python project</summary>

Click the NOMA logo and choose **NOMA Studio**. This example shows an orbital mechanics project with its Python module and tests.

![NOMA Studio editor with the Orbit Python project, source tree and review tools](docs/images/noma-studio-0.8.5-en.png)

</details>

[0.8.5 validation and limitations](docs/VALIDATION-0.8.5.md) · [Release notes](docs/releases/v0.8.5.md)

## Earlier benchmark on one desktop (0.6.0)

A Ryzen 7 5800X with a Radeon RX 6700 XT completed **780 generations across 13 models**, using CPU and Vulkan. Calibration selected a 2B model for Instant, a 9B model for Comfort and a 4B model for the two reasoning levels. A laptop with shared graphics memory can produce different recommendations. The report includes the questions, scores, timings and limits of the comparison. [Validation report](docs/VALIDATION-0.6.md) · [52 benchmark results (CSV)](benchmarks/results/desktop-0.6.0.csv)

The Windows x64 preview includes CPU inference and compatible GPU backends. Sensor and driver coverage varies. Windows 11 laptops, NVIDIA and Intel hardware need additional field testing.

## Contribute

- **Test on a laptop.** [Share a Quick calibration result](https://github.com/Alper-YLMZ/NOMA/issues/16), especially with integrated graphics. A short report is useful even if calibration stops. Keep chats, keys and personal paths private.
- **Open a first pull request.** Pick an [open starter task](https://github.com/Alper-YLMZ/NOMA/labels/good%20first%20issue). English and French are both welcome. You can run the test suites without any model weights.
- **Work on Studio.** Help [validate generated games](https://github.com/Alper-YLMZ/NOMA/issues/19) or explore the [technical issues](https://github.com/Alper-YLMZ/NOMA/labels/help%20wanted).

[Contributing](CONTRIBUTING.md) · [Build and test](docs/BUILD.md) · [Security](SECURITY.md) · [Studio and Documents](docs/WORKSPACES.md) · [Local API](docs/API.md) · [Architecture](docs/ARCHITECTURE.md) · [Release history](CHANGELOG.md)

NOMA is released under the [MIT license](LICENSE). Models, engines and bundled dependencies retain their respective licenses. [Third-party notices](THIRD_PARTY_NOTICES.md)
