<p align="center"><img src="public/assets/noma-mark.png" width="96" alt="NOMA"></p>
<h1 align="center">NOMA</h1>
<p align="center"><strong>Une IA locale à la mesure de votre ordinateur.</strong><br>Neural Orchestration, Machine Adaptation</p>

NOMA prépare des modèles adaptés à votre PC, mesure leur fonctionnement et choisit le niveau d’effort pour chaque question. Vous pouvez conserver les recommandations ou attribuer un modèle compatible à chaque niveau de réflexion.

[Dépôt GitHub](https://github.com/Alper-YLMZ/NOMA) · [Contribuer](CONTRIBUTING.md) · [Sécurité](SECURITY.md) · [Historique des versions](CHANGELOG.md)

**Version 0.4.1, expérimentale · Windows 10/11 x64 · MIT.** Le projet est développé et testé localement. Les portages macOS, Linux et NPU ne sont pas livrés. NOMA ne promet pas les capacités d’un grand modèle distant sur un ordinateur modeste.

## Ce qui fonctionne

- **Documents** : rédiger et enregistrer un brouillon local, ouvrir une réponse du chat dans l’éditeur, exporter en Word ou en PDF, lire le texte d’un DOCX ou d’un PDF numérique.
- **Studio** : importer des fichiers ou un dossier, analyser une tâche, relire les différences fichier par fichier et restaurer une révision. Les extensions déclaratives permettent de réutiliser des consignes. La copie de travail peut être exportée en ZIP.

- Chat redimensionné, paramètres par catégories avec recherche, Century Gothic et navigation sobre des dossiers. Modification/régénération conservant la discussion originale.
- Moniteur avec courbes réelles, historique borné et état des capteurs ; essais rapides ou approfondis consultables et calcul arithmétique déterministe en mode Automatique.
- Personnalisation facultative, quinze choix de thèmes dont système, logo adaptatif ou monochrome ; calibrage avant la première discussion.
- Routage Automatique, Instantané, Confort, Réfléchi et Approfondi. Les questions de calcul et de mécanique privilégient le profil de réflexion.
- Alternatives compatibles avec la mémoire disponible, choix manuel par niveau, essai avant activation et retour aux recommandations.
- Mesures enregistrées : chargement, premier token, débit, durée, RAM résidente, marge mémoire et, lorsque disponibles, VRAM, températures et énergie GPU échantillonnée.
- Pause/reprise manuelle ; cadence réduite ou attente de refroidissement sans abandon de la réponse. Mémoire critique : arrêt de sécurité. Les pauses conservent la mémoire du modèle sans durée maximale imposée.
- Formules LaTeX rendues localement avec KaTeX, code coloré et copiable ; diagnostics compressés par génération avec compteurs exacts du moteur, températures disponibles et changements de cadence.
- Historique local, recherche, dossiers, renommage, épinglage, proposition de classement modifiable avant validation, titres suggérés par le modèle après trois messages utilisateur, Markdown et code coloré.
- Photos sur matériel compatible après préparation du modèle visuel ; fichiers texte ; recherche Web facultative et explicitement activée.
- API locale compatible avec une partie de l’API OpenAI, protégée par clé et désactivée par défaut. Exposition LAN facultative.
- Setup par utilisateur, menu Démarrer, inscription dans les applications Windows et désinstalleur. Les discussions et modèles sont conservés à la désinstallation.

Consultez [les changements](CHANGELOG.md), [le protocole d’essais](docs/BENCHMARKS.md), [l'étude de télémétrie Windows](docs/TELEMETRY-WINDOWS.md) et [l'audit LibreHardwareMonitor/PawnIO](docs/LHM-PAWNIO-AUDIT-2026-12-05.md).

Taille de fenêtre conseillée : au moins 640 × 420 pixels CSS ; les résolutions et facteurs d'échelle Windows peuvent produire un viewport différent des pixels physiques.

## Installation et premier lancement

Utilisez un setup construit depuis cette source ou un installateur publié dans les [Releases du dépôt officiel](https://github.com/Alper-YLMZ/NOMA/releases). La préparation locale d’une version n’implique pas que sa release GitHub soit déjà publiée. Vérifiez les empreintes SHA-256 fournies avec chaque distribution.

Le lanceur et le setup ne sont pas encore signés Authenticode ; une signature de distribution reste prévue. Ne désactivez pas votre antivirus pour installer NOMA. Le runtime Python officiel et les téléchargements de modèles/moteurs sont vérifiés séparément.

1. Lancez le setup, choisissez le dossier et le raccourci facultatif.
2. Choisissez votre thème et, si souhaité, votre prénom et quelques préférences.
3. Lancez le calibrage obligatoire. Seuls les modèles sélectionnés et le moteur nécessaire sont téléchargés ; les fichiers sont vérifiés par SHA-256.
4. Discutez en local. Dans **Réglages → Personnaliser les modèles par niveau**, essayez une alternative si le compromis vitesse/pertinence ne vous convient pas.

Après une mise à jour depuis 0.1, relancez le calibrage proposé pour bénéficier des nouvelles recommandations ; le profil précédent reste utilisable en attendant.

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

## Développer

Python 3.13 et Node.js 22.12+ sont recommandés. Le lanceur et le setup sont construits avec le compilateur .NET Framework livré avec Windows.

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
npm ci
npm run build
.venv\Scripts\python noma.py
```

```powershell
python -m unittest discover -s tests -p "test_*.py" -v
python -m ruff check backend noma.py scripts tests
python scripts/check_release.py
npm run format:check
npm run test:ui
npm run test:sites
python scripts/build_transparent.py
```

Le build Windows produit `release/v0.4.1/NOMA-Setup.exe` et une archive portable, sans modèles, données personnelles ou Python global requis chez l’utilisateur. Il utilise un runtime officiel Python vérifié, un petit lanceur .NET et des sources backend lisibles. Un dossier de destination existant n’est pas écrasé. Les intégrations réelles sont explicites, nécessitent des modèles locaux et utilisent un répertoire `validation/` isolé ; voir le protocole.

## Projet et contributions

[Architecture](docs/ARCHITECTURE.md) · [Contribuer](CONTRIBUTING.md) · [Feuille de route](docs/ROADMAP.md) · [Sécurité](SECURITY.md) · [Licences tierces](THIRD_PARTY_NOTICES.md)

Les échanges suivent les [règles de conduite](CODE_OF_CONDUCT.md). Les pull requests indiquent le problème traité, les vérifications réalisées et les machines réellement testées. La CI vérifie Python et le client sur Windows et Linux ; cela ne signifie pas que l’application Linux est livrée.

Le code NOMA est sous licence MIT. Les moteurs et modèles conservent leurs licences respectives ; leurs sources, révisions et empreintes sont dans `backend/catalogue.json`. Les références du catalogue ne sont pas toutes validées sur chaque architecture : les contributions de compatibilité et les rapports reproductibles sont bienvenus.
