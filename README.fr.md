<p align="center"><img src="public/assets/noma-mark.svg" width="82" alt=""></p>
<h1 align="center">NOMA</h1>
<p align="center"><strong>Une IA locale qui choisit ses modèles selon leurs performances sur votre PC.</strong></p>
<p align="center">
  <a href="https://github.com/Alper-YLMZ/NOMA/releases/download/v0.8.5/NOMA-Setup.exe"><strong>Télécharger pour Windows x64</strong></a> ·
  <a href="https://github.com/Alper-YLMZ/NOMA/releases/tag/v0.8.5">Version portable et empreintes</a> ·
  <a href="#contribuer">Contribuer</a> ·
  <a href="./README.md">English</a>
</p>
<p align="center"><sub>Windows 10 et 11 x64 · Préversion 0.8.5 · Français et anglais · MIT</sub></p>

NOMA teste plusieurs modèles sur votre ordinateur, puis s’appuie sur leur rapidité et la justesse de leurs réponses pour choisir celui qui convient à chaque demande. Vous pouvez aussi régler le niveau de réflexion vous-même.

![Exemple dans NOMA 0.8.5 en français. Le chat compare la force nécessaire avec deux longueurs de clé et affiche les formules.](docs/images/noma-chat-0.8.5-fr.png)

*Conversation de démonstration dans l’application Windows. [Voir le sélecteur de réflexion](docs/images/noma-modes-0.8.5-fr.png).*

## Premiers pas

1. **Installez NOMA.** Téléchargez `NOMA-Setup.exe` et `SHA256SUMS.txt` depuis la [version 0.8.5](https://github.com/Alper-YLMZ/NOMA/releases/tag/v0.8.5). L’installateur est non signé. Comparez l’empreinte obtenue avec `Get-FileHash .\NOMA-Setup.exe -Algorithm SHA256` à celle du fichier publié. En cas de mise à jour, gardez le dossier existant.
2. **Choisissez votre langue.** Le premier écran propose le français et l’anglais. NOMA suit la langue d’affichage de Windows, avec l’anglais par défaut si Windows n’est pas en français. Vous pouvez changer ce choix dans **Réglages → Général** sans perdre votre brouillon.
3. **Lancez le calibrage.** Le mode **Rapide** prépare une sélection limitée. Le mode **Complet** estime le téléchargement et compare les modèles et moteurs compatibles. Les premiers téléchargements nécessitent une connexion.

Après cette étape, le chat et Studio fonctionnent en local, sans compte ni télémétrie automatique. Si vous activez la recherche Web, votre requête est envoyée aux moteurs de recherche.

<details>
<summary>Voir l’installateur et le choix de langue dans NOMA</summary>

![Sélecteur de langue sur la première page de l’installateur Windows](docs/images/noma-setup-0.8.5-fr.png)

![Réglages généraux de NOMA et langue de l’interface](docs/images/noma-settings-0.8.5-fr.png)

</details>

Vous utilisez le ZIP plutôt que l’installateur ? Consultez les [étapes pour la version portable sous Windows](docs/BUILD.md#try-the-windows-portable-edition) (en anglais).

## Les espaces de travail

| Espace | Utilisation |
| --- | --- |
| Assistant | Discutez en local, classez les échanges par dossier, lisez du code et des formules mis en forme. Un modèle de vision compatible peut analyser une photo. |
| Rédaction | Choisissez la police, la taille et l’alignement. Rédigez avec NOMA ou comparez et appliquez une réécriture du passage choisi. Exportez en Word ou PDF et extrayez le texte de fichiers existants. |
| Studio | Créez depuis une discussion ou importez une copie du projet. Relisez les modifications, exécutez les tests Python et JavaScript en environnement isolé, compilez des modules TypeScript et restaurez une révision. L’accès étendu ajoute une relecture par un second modèle. |
| Performances | Comparez l’exactitude des réponses, le chargement, le premier texte visible et le débit. Suivez les températures disponibles et la réaction du moteur à la charge. |

<details>
<summary>Découvrir Studio avec un exemple de projet Python</summary>

Cliquez sur le logo NOMA et ouvrez **NOMA Studio**. L’éditeur ci-dessous présente un petit projet de mécanique orbitale avec son fichier de tests.

![Éditeur de NOMA Studio avec le projet Python Orbit, son arborescence et les outils de révision](docs/images/noma-studio-0.8.5-fr.png)

</details>

[Essais et limites de la 0.8.5](docs/VALIDATION-0.8.5.md) · [Notes de version](docs/releases/v0.8.5.md)

## Mesures antérieures sur un poste fixe (0.6.0)

Sur un Ryzen 7 5800X et une Radeon RX 6700 XT, **13 modèles ont terminé 780 générations**, sur CPU et Vulkan. Le calibrage a retenu un modèle 2B pour Instantané, un 9B pour Confort et un 4B pour les deux niveaux de raisonnement. Un portable à mémoire partagée peut obtenir d’autres recommandations. [Bilan des essais](docs/VALIDATION-0.6.md) · [52 résultats de benchmark (CSV)](benchmarks/results/desktop-0.6.0.csv)

## Moteurs et matériel

| Matériel | Prise en charge dans la préversion Windows x64 |
| --- | --- |
| CPU Intel ou AMD | Moteur CPU intégré, testé sur Ryzen 7 5800X. |
| GPU AMD ou Intel | Vulkan selon le pilote. Essais physiques sur Radeon RX 6700 XT. |
| GPU NVIDIA | CUDA sur configuration compatible. Validation physique à compléter. |
| ROCm et SYCL | Moteurs optionnels expérimentaux. |
| NPU et Apple Silicon | L’accélération NPU et le portage Apple Silicon restent à développer. |

Les températures disponibles dépendent des capteurs et des pilotes. Des essais complémentaires sur des portables Windows 11 restent nécessaires.

## Contribuer

- **Tester sur un portable.** [Partagez le résultat du calibrage rapide](https://github.com/Alper-YLMZ/NOMA/issues/16), surtout avec un GPU intégré. Un retour est utile même si le calibrage s’interrompt. Gardez les discussions, les clés et les chemins personnels privés.
- **Proposer une première modification.** Choisissez un [sujet accessible](https://github.com/Alper-YLMZ/NOMA/labels/good%20first%20issue). Le français et l’anglais sont les bienvenus. Vous pouvez lancer les tests sans télécharger de modèle.
- **Travailler sur Studio.** Aidez à [vérifier les jeux générés](https://github.com/Alper-YLMZ/NOMA/issues/19) ou explorez les [sujets techniques](https://github.com/Alper-YLMZ/NOMA/labels/help%20wanted).

[Contribuer](CONTRIBUTING.md) · [Compiler et tester](docs/BUILD.md) · [Sécurité](SECURITY.md) · [Studio et Documents](docs/WORKSPACES.md) · [API locale](docs/API.md) · [Architecture](docs/ARCHITECTURE.md) · [Historique](CHANGELOG.md)

Le code de NOMA est sous [licence MIT](LICENSE). Les modèles, moteurs et dépendances conservent leurs licences respectives. [Notices tierces](THIRD_PARTY_NOTICES.md)
