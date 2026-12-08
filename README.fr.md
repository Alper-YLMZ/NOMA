<p align="center"><img src="public/assets/noma-mark.svg" width="104" alt="NOMA"></p>
<h1 align="center">NOMA</h1>
<p align="center"><strong>Un assistant IA local qui s’adapte à votre PC Windows.</strong></p>

NOMA prépare des modèles adaptés à votre PC, mesure leur fonctionnement et choisit le niveau d’effort pour chaque question. Vous pouvez conserver les recommandations ou attribuer un modèle compatible à chaque niveau de réflexion.

**[Télécharger NOMA pour Windows](https://github.com/Alper-YLMZ/NOMA/releases/tag/v0.5.0)** · [Compilation](docs/BUILD.md) · [Historique des versions](CHANGELOG.md) · [English](README.md)

**Préversion 0.5.0 · Windows 10/11 x64 · MIT.**

![NOMA 0.5.0 en thème Iris, avec une réponse de mécanique et une formule mise en page](docs/images/noma-chat-0.5.0.jpg)

## En pratique

- **Calibrage et chat.** Sur le même PC, une reformulation courte peut utiliser un modèle léger et un problème de mécanique un modèle plus capable. Consultez le choix automatique, essayez une alternative ou revenez aux recommandations.
- **Documents.** Relisez le texte d’un PDF ou d’un DOCX, rédigez un brouillon et exportez-le en PDF ou Word. Les PDF scannés demandent un OCR préalable.
- **Studio.** Importez une copie de travail, préparez un plan, relisez les différences fichier par fichier et restaurez une révision. Le Studio ne lance pas le code proposé.
- **Mesures.** Comparez l’exactitude, le chargement, le premier token, le débit et la mémoire. Les températures s’affichent lorsque les capteurs sont accessibles.

[Guide Web, Documents et Studio](docs/WORKSPACES.md) · [API locale](docs/API.md) · [Protocole de benchmark](docs/BENCHMARKS.md)

## Installation et premier lancement

Téléchargez `NOMA-Setup.exe` et `SHA256SUMS.txt` depuis la [page de la préversion Windows](https://github.com/Alper-YLMZ/NOMA/releases/tag/v0.5.0). Dans PowerShell, comparez le résultat de `Get-FileHash .\NOMA-Setup.exe -Algorithm SHA256` à l’empreinte du setup.

Le lanceur et le setup ne sont pas encore signés Authenticode ; une signature de distribution reste prévue. Ne désactivez pas votre antivirus pour installer NOMA. Le runtime Python officiel et les téléchargements de modèles/moteurs sont vérifiés séparément.

1. Lancez le setup, choisissez le dossier et le raccourci facultatif.
2. Choisissez votre thème et, si souhaité, votre prénom et quelques préférences.
3. Lancez le calibrage obligatoire. Seuls les modèles sélectionnés et le moteur nécessaire sont téléchargés ; les fichiers sont vérifiés par SHA-256.
4. Discutez en local. Dans **Réglages → Personnaliser les modèles par niveau**, essayez une alternative si le compromis vitesse/pertinence ne vous convient pas.

Après une mise à jour depuis 0.1, relancez le calibrage proposé pour bénéficier des nouvelles recommandations ; le profil précédent reste utilisable en attendant.

Lors d’une mise à jour, le setup propose le dossier de l’installation NOMA enregistrée la plus récente. Windows propose deux options à la désinstallation. Conserver les données permet de retrouver discussions, projets, réglages et modèles lors d’une réinstallation. La suppression de ces données demande une confirmation distincte.

Une connexion est nécessaire aux téléchargements initiaux. Après préparation, la génération fonctionne sans Internet. La recherche Web envoie la question au moteur de recherche lorsqu’elle est activée ; le modèle de génération reste local. Pas de compte ni de télémétrie automatique.

## Moteurs et matériel

| Matériel | Chemin actuel | État |
| --- | --- | --- |
| CPU Intel/AMD x64 | llama.cpp CPU, threads bornés | Intégré, testé sur un PC AMD ; autres CPU à valider |
| GPU AMD / Intel | Vulkan, avec offload CPU/GPU selon capacité | Intégré, testé sur un GPU AMD ; autres GPU à valider |
| GPU NVIDIA | CUDA 12.4, puis repli Vulkan/CPU | Intégré avec artefacts officiels figés ; matériel NVIDIA non testé dans cette passe |
| AMD ROCm / Intel SYCL | Adaptateurs llama.cpp et manifestes figés | Expérimental, essayé si runtime optionnel déjà préparé ; dépendances et compatibilité à valider |
| Apple Silicon | Metal / MLX | Portage prévu, non intégré |
| NPU | ONNX Runtime GenAI et modèles spécifiques | Prévu, non intégré ; aucun support universel annoncé |

Le calibrage compare les moteurs candidats réellement utilisables. Il n’installe ni pilote, ni toolkit système, ni service de surveillance. Une VRAM dédiée inconnue n’est pas assimilée à la RAM partagée. Les modèles sont admis selon la RAM disponible avec une marge de sécurité ; un chargement peut encore échouer et déclencher un repli explicite.

## Raisonnement, limites et températures

Un modèle plus lourd n’est pas systématiquement meilleur. Les modes Réfléchi et Approfondi autorisent le raisonnement du modèle sans plafond arbitraire de durée ou de sortie. Ils ne corrigent pas magiquement ses erreurs de physique, de calcul ou de connaissances. Contrôlez les unités, les hypothèses et les résultats importants.

La génération se poursuit jusqu’à la fin indiquée par le modèle, votre arrêt ou une erreur réelle. À saturation du contexte physique, NOMA poursuit dans une nouvelle fenêtre en conservant la demande et la fin de la réponse ; ce déplacement peut perdre des détails anciens. Une limite explicitement demandée par un client API reste respectée. Les benchmarks courts gardent leurs propres limites.

Sous Windows, NOMA peut lire les températures via le pilote AMD existant (ADL), `nvidia-smi` ou un fournisseur WMI LibreHardwareMonitor/OpenHardwareMonitor déjà actif. Aucun pilote de capteurs n’est installé. Sous les systèmes fournissant des capteurs à psutil, ceux-ci peuvent également être lus. Les sondes absentes sont affichées comme indisponibles, jamais inventées. Les seuils de pause sont abaissables dans les réglages, avec plafonds CPU 85 °C et GPU 83 °C ; le point chaud GPU dispose d’une garde supplémentaire. Ces seuils applicatifs ne remplacent pas les protections du constructeur.

La batterie, la chaleur et la forte charge CPU externe réduisent la cadence. Le moteur fonctionne à priorité réduite et attend le refroidissement si nécessaire, puis reprend automatiquement. Il ne consulte pas les titres de fenêtres ni les contenus des autres applications. La pause garde les poids et le contexte en mémoire : elle ne résout pas une pénurie de RAM.

Les **Diagnostics** accessibles dans les réglages et sous chaque réponse enregistrent localement les mesures dans des journaux JSONL compressés. Les compteurs de tokens proviennent du moteur, avec leur provenance ; les sondes sont horodatées et peuvent être indisponibles. Le texte des échanges, le raisonnement et les clés ne sont pas copiés dans ces journaux. Les identifiants de discussion et l’empreinte matérielle y figurent : relisez les fichiers avant partage. Vous pouvez désactiver la collecte et régler la conservation (30 jours par défaut, plafond de 512 Mio pour les anciens journaux terminés).

## Benchmarks : des mesures, pas une promesse commerciale

Le protocole court `noma-mechanics-smoke-v1` utilise une même graine, un même plafond de sortie et trois exercices numériques à réponse exacte (arithmétique, force, énergie d’un ressort), plus une courte génération de texte. Il vérifie quelques cas élémentaires ; il ne mesure pas l’intelligence générale d’un modèle.

Les résultats préliminaires et leur portée sont décrits dans [le protocole de benchmark](docs/BENCHMARKS.md). Nous ne revendiquons pas encore une supériorité sur Ollama, LM Studio ou d’autres solutions à temps, qualité et énergie égaux. Une telle affirmation exige plusieurs machines, des répétitions et une évaluation indépendante plus riche.

L’interface permet de comparer un ou deux modèles et d’exporter les mesures en JSON. L’export exclut conversations, profil personnel, chemins, empreinte machine et clés API ; il contient les caractéristiques CPU/GPU/RAM. **Relisez-le avant de le partager. Aucun envoi automatique n’a lieu.** La base communautaire volontaire est une étape future.

## Compiler

Le [guide de compilation](docs/BUILD.md) couvre les prérequis, le démarrage depuis les sources, les tests et la création du setup. L’installateur fournit son propre runtime Python vérifié.

## Projet et contributions

[Architecture](docs/ARCHITECTURE.md) · [Contribuer](CONTRIBUTING.md) · [Feuille de route](docs/ROADMAP.md) · [Sécurité](SECURITY.md) · [Licences tierces](THIRD_PARTY_NOTICES.md)

Les échanges suivent les [règles de conduite](CODE_OF_CONDUCT.md). Les pull requests indiquent le problème traité, les vérifications réalisées et les machines réellement testées. La CI vérifie Python et le client sur Windows et Linux ; cela ne signifie pas que l’application Linux est livrée.

Le code NOMA est sous licence MIT. Les moteurs et modèles conservent leurs licences respectives ; leurs sources, révisions et empreintes sont dans `backend/catalogue.json`. Les références du catalogue ne sont pas toutes validées sur chaque architecture : les contributions de compatibilité et les rapports reproductibles sont bienvenus.
