<p align="center"><img src="public/assets/noma-mark.svg" width="82" alt=""></p>
<h1 align="center">NOMA</h1>
<p align="center"><strong>Une IA locale qui choisit ses modèles selon leurs performances sur votre PC.</strong></p>
<p align="center">
  <a href="https://github.com/Alper-YLMZ/NOMA/releases/download/v0.8.3/NOMA-Setup.exe"><strong>Télécharger pour Windows x64</strong></a> ·
  <a href="https://github.com/Alper-YLMZ/NOMA/releases/tag/v0.8.3">ZIP portable et empreintes</a> ·
  <a href="#contribuer">Contribuer</a> ·
  <a href="./README.md">English</a>
</p>

**Windows 10 et 11 · Préversion 0.8.3 · Interface en français · MIT**

Demandez de l’aide en maths et NOMA vous invite à envoyer l’énoncé. Précisez la masse et l’accélération et il peut passer à un modèle de raisonnement. Le calibrage mesure les modèles compatibles sur votre matériel pour tenir compte de la vitesse et de la justesse des réponses. Vous pouvez aussi choisir vous-même parmi quatre niveaux.

![Une discussion dans NOMA 0.8.3 passe d’une demande de précision à un calcul de mécanique](docs/images/noma-chat-0.8.3.png)

Les discussions et Studio fonctionnent en local après les téléchargements initiaux. Aucun compte requis, aucune télémétrie automatique. La recherche Web facultative envoie votre question aux moteurs de recherche.

<details>
<summary>Voir le nouvel installateur Windows et le sélecteur de réflexion</summary>

<p>
  <img src="docs/images/noma-setup-0.8.3.png" width="53%" alt="Installateur Windows au premier lancement">
  <img src="docs/images/noma-reasoning-0.8.3.png" width="41%" alt="Automatique et quatre niveaux de réflexion manuels">
</p>

Le setup détecte une installation enregistrée. Gardez son dossier pour conserver discussions, modèles et projets. Dans le chat, les flèches permettent de parcourir les niveaux et Échap ferme le menu en préservant le brouillon.

</details>

## Premier lancement

1. Téléchargez l’installateur et `SHA256SUMS.txt` depuis la [version 0.8.3](https://github.com/Alper-YLMZ/NOMA/releases/tag/v0.8.3). Dans PowerShell, comparez le résultat de `Get-FileHash .\NOMA-Setup.exe -Algorithm SHA256` à l’empreinte publiée. L’installateur est non signé.
2. Installez NOMA, choisissez votre thème et lancez le calibrage. Le parcours **rapide** prépare une sélection réduite. Le parcours **complet** annonce le téléchargement estimé et teste chaque modèle et moteur admissible sur votre PC.
3. Posez une question en mode **Automatique**. Dans les réglages, consultez les performances mesurées, essayez une alternative par niveau de réflexion ou rétablissez les recommandations.

Vous utilisez le ZIP plutôt que l’installateur ? Consultez les [étapes pour la version portable sous Windows](docs/BUILD.md#try-the-windows-portable-edition) (en anglais).

## Les espaces de travail

| Espace | Utilisation |
| --- | --- |
| Assistant | Discutez en local, classez les échanges par dossier, lisez du code et des formules mis en forme. Un modèle de vision compatible peut analyser une photo. La recherche Web facultative transmet la question aux fournisseurs de recherche. |
| Rédaction | Choisissez la police, la taille et l’alignement. Rédigez avec NOMA ou comparez et appliquez une réécriture du passage choisi. Exportez en Word ou PDF et extrayez le texte de fichiers existants. |
| Studio | Créez depuis une discussion ou importez une copie du projet. Relisez les modifications, exécutez les tests Python et JavaScript en environnement isolé, compilez des modules TypeScript et restaurez une révision. L’accès étendu ajoute une relecture par un second modèle. |
| Performances | Comparez l’exactitude des réponses, le chargement, le premier texte visible et le débit. Suivez les températures disponibles et la réaction du moteur à la charge. |

[Nouveautés et vérifications de la 0.8.3](docs/VALIDATION-0.8.3.md) · [Notes de version](docs/releases/v0.8.3.md)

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

NOMA se lance sans compte et sans télémétrie automatique. Les températures disponibles dépendent des capteurs et des pilotes. Le parcours d’installation et de mise à jour a été testé sous Windows 10. Les portables Windows 11 demandent encore des essais matériels.

## Contribuer

- **Tester sur un portable.** [Partagez le résultat du calibrage rapide](https://github.com/Alper-YLMZ/NOMA/issues/16), surtout avec un GPU intégré. Un retour est utile même si le calibrage s’interrompt. Gardez les discussions, les clés et les chemins personnels privés.
- **Proposer une première modification.** Choisissez un [sujet accessible](https://github.com/Alper-YLMZ/NOMA/labels/good%20first%20issue). Le français et l’anglais sont les bienvenus. Vous pouvez lancer les tests sans télécharger de modèle.
- **Travailler sur Studio.** Aidez à [vérifier les jeux générés](https://github.com/Alper-YLMZ/NOMA/issues/19) ou explorez les [sujets techniques](https://github.com/Alper-YLMZ/NOMA/labels/help%20wanted).

[Contribuer](CONTRIBUTING.md) · [Compiler et tester](docs/BUILD.md) · [Sécurité](SECURITY.md) · [Studio et Documents](docs/WORKSPACES.md) · [API locale](docs/API.md) · [Architecture](docs/ARCHITECTURE.md) · [Historique](CHANGELOG.md)

Le code de NOMA est sous [licence MIT](LICENSE). Les modèles, moteurs et dépendances conservent leurs licences respectives. [Notices tierces](THIRD_PARTY_NOTICES.md)
