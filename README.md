<p align="center">
  <img src="./public/assets/noma-mark.svg" width="110" alt="Logo NOMA">
</p>
<h1 align="center">NOMA</h1>
<p align="center"><strong>Local AI. Built around your hardware.</strong><br>
Une IA locale à la mesure de votre ordinateur.<br>
<sub>Neural Orchestration, Machine Adaptation</sub></p>

<p align="center">
  <a href="./CHANGELOG.md">Versions</a> ·
  <a href="./CONTRIBUTING.md">Contribuer</a> ·
  <a href="./SECURITY.md">Sécurité</a> ·
  <a href="https://github.com/Alper-YLMZ/NOMA/releases">Releases</a>
</p>

---

**Version 0.3.0 — expérimentale · Windows 10/11 x64 · [MIT](./LICENSE)**

NOMA est un assistant IA local conçu pour adapter les modèles, les moteurs d'inférence et l'effort de génération aux capacités de chaque ordinateur. Le calibrage mesure les performances de la machine, propose des modèles compatibles et laisse l'utilisateur libre de modifier ses choix.

> État du dépôt : la présentation de la 0.3.0 est disponible. L'intégralité des sources reste à importer sur la branche principale. Les versions distribuées, lorsqu'elles sont publiées, sont accessibles dans Releases.

<p align="center">
  <img src="./docs/images/models.webp" width="760" alt="Aperçu des réglages de NOMA, extrait des ressources du projet">
</p>

## Ce que propose NOMA 0.3.0

| Fonctionnalité | Description |
| --- | --- |
| Intelligence adaptative | Calibrage local, sélection automatique et choix manuel des modèles par niveau. |
| Cinq niveaux | Automatique, Instantané, Confort, Réfléchi, Approfondi. |
| Ressources matérielles | CPU, GPU compatibles, suivi de la mémoire, températures disponibles et régulation thermique. |
| Benchmarks | Essais rapides ou approfondis, résultats par catégorie, mesures et export JSON. |
| Conversation | Historique, dossiers, recherche, Markdown, LaTeX et code coloré. |
| Interface | Chat redimensionnable, saisie ancrée et paramètres par catégories. |
| Confidentialité | Génération locale, pas de compte ni de télémétrie automatique. |
| Outils | Calcul arithmétique déterministe, pièces jointes, photos compatibles et recherche Web facultative. |

## Matériel et compatibilité

- **CPU Intel/AMD x64 :** llama.cpp CPU.
- **AMD / Intel :** Vulkan selon le matériel et le moteur disponibles.
- **NVIDIA :** CUDA ou repli Vulkan/CPU ; validation physique à élargir.
- **ROCm / SYCL :** chemins expérimentaux, dépendants des runtimes compatibles.

Les GPU intégrés, les capteurs et les modèles ne sont pas universellement compatibles. LibreHardwareMonitor/PawnIO, le NPU, WebView2 et les portages macOS/Linux ne sont pas livrés dans la 0.3.0.

## Mesurer, plutôt que promettre

NOMA enregistre le temps de chargement, le temps avant le premier token, le débit, la durée de génération, la mémoire et les températures lorsqu'elles sont accessibles. Les essais approfondis évaluent plusieurs catégories de tâches.

Le projet ne revendique pas encore une supériorité sur Ollama ou LM Studio : il faut des comparaisons reproductibles sur plusieurs configurations, à qualité et conditions comparables.

## Installation

Consultez les [Releases officielles](https://github.com/Alper-YLMZ/NOMA/releases) pour les distributions éventuellement disponibles.

L'installateur de cette version est expérimental et non signé Authenticode. Vérifiez les empreintes des fichiers lorsqu'elles sont fournies ; ne désactivez pas votre antivirus. Les téléchargements initiaux nécessitent Internet. Ensuite, la génération fonctionne localement. La recherche Web, lorsqu'elle est activée, transmet la demande au moteur de recherche.

## Contribuer

Les retours de test sur différentes configurations matérielles seront particulièrement utiles : compatibilité GPU et iGPU, mesures reproductibles, fiabilité des capteurs et accessibilité de l'interface.

Consultez [les règles de contribution](./CONTRIBUTING.md) et [les consignes de sécurité](./SECURITY.md).

## Licence

Le code de NOMA est destiné à être distribué sous [licence MIT](./LICENSE). Les modèles, moteurs et dépendances conservent leurs licences respectives.
