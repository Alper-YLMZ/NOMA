# Composants et modèles tiers

## Studio runtimes

Studio bundles QuickJS via quickjs-emscripten-core and the jitl WASM build (0.32.0, MIT), Wasmtime Python 51.0.0 (Apache-2.0 WITH LLVM-exception), and a CPython 3.15.2 WASI guest (Python Software Foundation License and included component notices). The Windows host uses a separate CPython 3.13.17 runtime. Pinned vendor archives and SHA-256 values are defined in `scripts/build_transparent.py`. The portable distribution includes dependency notices and upstream license files.

NOMA est sous licence MIT. Cette licence ne remplace pas celles des composants et modèles qu’elle utilise.

| Composant | Licence | Source |
| --- | --- | --- |
| llama.cpp / ggml | MIT | https://github.com/ggml-org/llama.cpp |
| Python | PSF | https://www.python.org/psf/license/ |
| psutil | BSD-3-Clause | https://github.com/giampaolo/psutil |
| Pillow (Windows package excludes the unused ImageMath module and native extension) | HPND | https://github.com/python-pillow/Pillow |
| highlight.js | BSD-3-Clause | https://github.com/highlightjs/highlight.js |
| React / React DOM | MIT | https://github.com/facebook/react |
| Vite (construction) | MIT | https://github.com/vitejs/vite |
| Phosphor Icons | MIT | https://github.com/phosphor-icons/react |
| Marked | MIT | https://github.com/markedjs/marked |
| KaTeX | MIT | https://github.com/KaTeX/KaTeX |
| DOMPurify | Apache-2.0 ou MPL-2.0 | https://github.com/cure53/DOMPurify |
| esbuild-wasm | MIT | https://github.com/evanw/esbuild |
| sax | BlueOak-1.0.0 | https://github.com/isaacs/sax-js |
| stable-diffusion.cpp (moteur Images facultatif) | MIT | https://github.com/leejet/stable-diffusion.cpp |
| FLUX.2 klein 4B, décodeur FLUX.2, Qwen3 4B (poids Images facultatifs) | Apache-2.0 | Révisions et empreintes dans `backend/image_catalogue.json` |
| docx | MIT | https://github.com/dolanmiu/docx |
| pdfmake | MIT | https://github.com/bpampuch/pdfmake |
| PDF.js | Apache-2.0 | https://github.com/mozilla/pdf.js |
| fflate | MIT | https://github.com/101arrowz/fflate |
| Roboto (PDF) | SIL OFL 1.1 | https://github.com/googlefonts/roboto-3-classic |

Les modèles Qwen3.5, SmolLM2/3, Granite et Ministral du catalogue portent une licence Apache-2.0 ; Phi-4-mini-instruct porte une licence MIT. Les fiches de chaque fichier et les révisions exactes sont référencées dans `backend/catalogue.json`. Les conversions GGUF Unsloth ne changent pas la licence du modèle d’origine.

La distribution portable inclut un dossier `licenses` contenant les textes de licence disponibles des dépendances empaquetées et du moteur. Les poids ne sont pas inclus dans l’archive de distribution. Ils sont téléchargés séparément, uniquement pour le profil choisi.

Le nom et le symbole NOMA sont une identité de travail pour ce projet. Le symbole a été préparé avec une assistance de génération d’image. Le code et la documentation ont été développés avec assistance IA, puis vérifiés par des tests et des essais locaux documentés ; cela ne constitue pas un audit indépendant.

PyInstaller n’est plus utilisé dans la construction ni dans les distributions actuelles. Les archives de moteurs téléchargées facultativement peuvent contenir des bibliothèques CUDA, ROCm ou SYCL : celles-ci conservent leurs licences d’éditeur et les notices de leurs archives officielles. NOMA ne redistribue pas le pilote AMD utilisé pour lire les capteurs, ni LibreHardwareMonitor/OpenHardwareMonitor.

Century Gothic est une police propriétaire. NOMA la demande lorsqu’elle est installée et utilise une police de secours sinon ; aucun fichier de police Century Gothic n’est inclus. Les déclarations d’interface AMD ADL adaptées sont créditées sous licence MIT dans `docs/licenses/AMD-ADL-SDK.txt`. Le symbole est désormais conservé en master SVG et exporté en PNG/ICO par une géométrie native ; le crédit historique de sa conception initiale reste ci-dessus.

## Windows window and optional Flask pack

The distribution includes the Microsoft WebView2 SDK 1.0.4370.26 managed bindings and x64 loader. Its redistribution terms ship in licenses/WebView2-SDK.txt. The desktop window uses the Microsoft Evergreen runtime installed on the computer. [WebView2 SDK](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.4370.26)

At the user's request Studio downloads Deno (MIT), Pyodide (MPL-2.0, with its bundled runtimes and notices), Flask, Werkzeug, Jinja2, MarkupSafe, itsdangerous, Click, Blinker and Colorama (BSD-family licenses). The application records pinned source URLs, versions, byte sizes and SHA-256 digests in backend/studio_flask_pack.json. Downloaded archives are retained locally with their upstream notices. No pack executable or Flask wheel is bundled in the setup. [Deno](https://github.com/denoland/deno) · [Pyodide](https://github.com/pyodide/pyodide) · [Pallets](https://palletsprojects.com/)
