# NOMA 0.2.2 — version expérimentale

Cette version prépare la première publication du projet sur [Alper-YLMZ/NOMA](https://github.com/Alper-YLMZ/NOMA). Elle conserve les fonctions de 0.2.1 et corrige plusieurs défauts détectés lors de la revue finale.

## Corrections

- Les diagnostics d’une ancienne réponse sont récupérés par leur identifiant, même après plus de 100 générations.
- Le panneau affiche le chargement, les erreurs, une actualisation manuelle et les motifs de fin en français.
- Une écriture de journal bloquée est signalée après une attente bornée et ne peut plus bloquer indéfiniment la fin d’une réponse.
- La purge respecte l’identifiant d’un journal actif. Les messages malformés sont refusés avant toute opération de modèle.
- L’horodatage interne du rafraîchissement visuel n’est plus conservé dans les discussions.
- Le routage reconnaît aussi les opérations courtes telles que `2 + 2` ou `12 divisé par 4`, pour privilégier la réflexion en mode Automatique. Le choix explicite Instantané reste respecté ; un modèle léger peut se tromper même en arithmétique.

## Sources et contributions

L’export public partage une liste explicite de fichiers autorisés avec les contrôles de publication. Les configurations personnelles d’assistant, Graphify, données, conversations, modèles, dépendances téléchargées et artefacts de test sont exclus. Les licences Python sont collectées depuis les dépendances effectivement embarquées dans le runtime.

La licence MIT, les règles de contribution, la politique de sécurité, le code de conduite, les modèles d’issues et de PR, Dependabot, l’historique des versions et la CI sont inclus. Les actions GitHub sont figées sur des commits vérifiés ; les permissions restent en lecture pour les vérifications.

## Validation et limites

Les tests automatisés couvrent notamment une génération ancienne hors de la liste récente, les identifiants invalides, la purge, une écriture bloquée et l’exclusion de fichiers sensibles. Les essais réels de 0.2.1 ont vérifié des réponses longues et la reprise sur plusieurs fenêtres de contexte sur un PC de validation.

Le setup reste Windows x64, expérimental et sans signature Authenticode. Les sondes dépendent du matériel et des pilotes présents ; CPU, NPU, macOS et toutes les combinaisons de GPU ne bénéficient pas des mêmes possibilités. Les limites de contexte et les erreurs possibles des modèles restent décrites dans le README. Les sources et le setup sont préparés localement ; la publication GitHub doit être explicitement déclenchée.
