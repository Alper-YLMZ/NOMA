# Composants et modèles tiers

NOMA est sous licence MIT. Cette licence ne remplace pas celles des composants et modèles qu’elle utilise.

| Composant | Licence | Source |
| --- | --- | --- |
| llama.cpp / ggml | MIT | https://github.com/ggml-org/llama.cpp |
| Python | PSF | https://www.python.org/psf/license/ |
| psutil | BSD-3-Clause | https://github.com/giampaolo/psutil |
| Pillow | HPND | https://github.com/python-pillow/Pillow |
| highlight.js | BSD-3-Clause | https://github.com/highlightjs/highlight.js |
| React / React DOM | MIT | https://github.com/facebook/react |
| Vite (construction) | MIT | https://github.com/vitejs/vite |
| Phosphor Icons | MIT | https://github.com/phosphor-icons/react |
| Marked | MIT | https://github.com/markedjs/marked |
| KaTeX | MIT | https://github.com/KaTeX/KaTeX |
| DOMPurify | Apache-2.0 ou MPL-2.0 | https://github.com/cure53/DOMPurify |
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
