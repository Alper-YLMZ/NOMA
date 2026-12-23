# Contributing to NOMA

We welcome pull requests in English or French. A laptop test, a reproducible example or a regression test can help as much as a new feature.

1. Choose an [open starter task](https://github.com/Alper-YLMZ/NOMA/labels/good%20first%20issue) or a [technical issue](https://github.com/Alper-YLMZ/NOMA/labels/help%20wanted). Check the discussion and open PRs first. A short note describing what you plan to try helps avoid duplicate work.
2. Fork the repository, branch from `main` and reproduce the behavior with a small synthetic example. For a test-only change, you can skip calibration and model downloads. Follow the [build guide](docs/BUILD.md#run-the-checks) for the applicable commands.
3. Keep the patch focused. Include a relevant test and describe what you actually ran. For UI changes, show the result in a test profile and include the window size. A draft PR is welcome if you need feedback.
4. Link the issue, mention the OS and limitations, and check the diff for private files. Never attach credentials, conversations, personal logs, model weights or paths with your account name. Use the [security policy](SECURITY.md) for private reports.

## Contribuer à NOMA

Les propositions en français et en anglais sont les bienvenues. Choisissez un [sujet de départ](https://github.com/Alper-YLMZ/NOMA/labels/good%20first%20issue) et regardez si une contribution est déjà ouverte. Partez de `main`, reproduisez le cas avec des données fictives et proposez une modification ciblée avec un test. Le [guide de compilation](docs/BUILD.md#run-the-checks) indique les commandes. Une proposition en brouillon permet de demander un avis dès le premier essai.

NOMA privilégie une sélection compréhensible, des téléchargements limités et un ordinateur qui reste utilisable pendant la génération.

- Gardez la détection matérielle en lecture seule. Pas d’installation de pilote, de modification matérielle du registre, de réglage de fréquence ou de plan d’alimentation.
- Tout modèle ajouté doit disposer d’une source identifiée, d’une licence vérifiée, d’un fichier GGUF unique, d’une révision figée, d’une taille et d’une empreinte SHA-256. Documentez sa place dans les règles de sélection.
- Une vitesse mesurée ne vaut pas une évaluation de qualité. Décrivez la machine, le moteur, le contexte et la question utilisés.
- Les tests unitaires ne doivent pas télécharger de poids ni solliciter de service d’inférence externe. Les essais réels sont explicites, bornés et enregistrés séparément.
- N’ajoutez pas de télémétrie implicite. Ne commitez ni conversations, ni journaux personnels, ni modèles.
- Utilisez des messages d’erreur concrets en français. Préservez les états d’arrêt, de reprise et de manque de mémoire.

Avant une proposition de changement, exécutez les tests, le contrôle Python, le formatage et la construction du client. Indiquez les machines réellement testées et les cas qui restent à vérifier.


L’installateur est autorisé à créer et retirer sa propre entrée de désinstallation HKCU et ses raccourcis. Le moteur ne doit pas modifier les réglages matériels. Les choix de modèle par niveau sont facultatifs et réversibles. Les contrôles de mémoire et de température s’appliquent aussi aux choix manuels.

Pour un rapport de performance, exportez les mesures depuis une instance de test, relisez le JSON et utilisez le modèle d’issue Benchmark. Ne mélangez pas des séries effectuées avec des versions de moteur, contextes, alimentations ou états thermiques différents. Distinguez résultats exacts, vérifications limitées et appréciation humaine.
