<p align="center"><img src="public/assets/noma-mark.svg" width="88" alt=""></p>
<h1 align="center">NOMA</h1>
<p align="center"><strong>Un assistant IA local qui se calibre sur votre PC Windows.</strong></p>
<p align="center">
  <a href="https://github.com/Alper-YLMZ/NOMA/releases/download/v0.6.0/NOMA-Setup.exe"><strong>Télécharger pour Windows x64</strong></a> ·
  <a href="https://github.com/Alper-YLMZ/NOMA/releases/tag/v0.6.0">Version portable et empreintes</a> ·
  <a href="./README.md">English</a>
</p>

NOMA fait tourner des modèles d’IA sur votre ordinateur. Au premier lancement, il mesure comment les modèles compatibles répondent à de vraies questions. Il utilise ces résultats pour choisir un modèle selon la demande, d’une simple précision à un problème de mécanique. Une fois le moteur et les modèles téléchargés, les discussions et Studio fonctionnent hors ligne.

![NOMA Studio avec le résultat d’un test Python et les autorisations du projet](docs/images/noma-studio-0.6.0.webp)

## Premier lancement

1. Téléchargez l’installateur et `SHA256SUMS.txt` depuis la [version 0.6.0](https://github.com/Alper-YLMZ/NOMA/releases/tag/v0.6.0). Dans PowerShell, comparez le résultat de `Get-FileHash .\NOMA-Setup.exe -Algorithm SHA256` à l’empreinte publiée. L’installateur est non signé.
2. Installez NOMA, choisissez votre thème et lancez le calibrage. Le parcours **rapide** prépare une sélection réduite. Le parcours **complet** annonce le téléchargement estimé et teste chaque modèle et moteur admissible sur votre PC.
3. Posez une question en mode **Automatique**. Dans les réglages, consultez les performances mesurées, essayez une alternative par niveau de réflexion ou rétablissez les recommandations.

Vous utilisez le ZIP plutôt que l’installateur ? Consultez les [étapes pour la version portable sous Windows](docs/BUILD.md#try-the-windows-portable-edition) (en anglais).

## Les espaces de travail

| Espace | Utilisation |
| --- | --- |
| Assistant | Discutez en local, classez les échanges par dossier, lisez du code et des formules mis en forme. Un modèle de vision compatible peut analyser une photo. La recherche Web facultative transmet la question aux fournisseurs de recherche. |
| Documents | Lisez le texte d’un PDF ou d’un document Word, rédigez un brouillon et exportez-le en DOCX éditable ou en PDF paginé. Les pages scannées demandent une reconnaissance de texte préalable. |
| Studio | Importez une copie du projet, relisez les modifications, exécutez les tests Python et JavaScript en environnement isolé, compilez des modules TypeScript et restaurez une révision. L’accès étendu ajoute une relecture par un second modèle. |
| Performances | Comparez l’exactitude des réponses, le chargement, le premier texte visible et le débit. Suivez les températures disponibles et la réaction du moteur à la charge. |

## Mesures sur un poste fixe

Sur un Ryzen 7 5800X et une Radeon RX 6700 XT, **13 modèles ont terminé 780 générations**, sur CPU et Vulkan. Le calibrage a retenu un modèle 2B pour Instantané, un 9B pour Confort et un 4B pour les deux niveaux de raisonnement. Un portable à mémoire partagée peut obtenir d’autres recommandations. [Bilan des essais](docs/VALIDATION-0.6.md) · [52 résultats de benchmark (CSV)](benchmarks/results/desktop-0.6.0.csv)

## Moteurs et matériel

| Matériel | Prise en charge dans la préversion Windows x64 |
| --- | --- |
| CPU Intel ou AMD | Moteur CPU intégré, testé sur Ryzen 7 5800X. |
| GPU AMD ou Intel | Vulkan selon le pilote. Essais physiques sur Radeon RX 6700 XT. |
| GPU NVIDIA | CUDA sur configuration compatible. Validation physique à compléter. |
| ROCm et SYCL | Moteurs optionnels expérimentaux. |
| NPU et Apple Silicon | L’accélération NPU et le portage Apple Silicon restent à développer. |

NOMA se lance sans compte et sans télémétrie automatique. Les températures disponibles dépendent des capteurs et des pilotes. Le parcours d’installation et de mise à jour a été testé sous Windows 10. Les portables Windows 11 demandent encore des essais matériels.

## Guides et contributions

[Compiler NOMA](docs/BUILD.md) · [Studio et Documents](docs/WORKSPACES.md) · [API locale](docs/API.md) · [Architecture](docs/ARCHITECTURE.md) · [Historique des versions](CHANGELOG.md)

Pour contribuer avec une autre configuration, lancez le benchmark, relisez l’export puis ouvrez un [rapport de mesures](https://github.com/Alper-YLMZ/NOMA/issues/new/choose). Pour le code et les signalements de sécurité, consultez le [guide de contribution](CONTRIBUTING.md) et la [politique de sécurité](SECURITY.md).

Le code de NOMA est sous [licence MIT](LICENSE). Les modèles, moteurs et dépendances conservent leurs licences respectives. [Notices tierces](THIRD_PARTY_NOTICES.md)
