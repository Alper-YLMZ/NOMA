# Fiche GitHub à préparer

**Dépôt :** [Alper-YLMZ/NOMA](https://github.com/Alper-YLMZ/NOMA), public, créé par le mainteneur.

**Description courte (About) :** Local AI that adapts to your PC: measured calibration, automatic routing, optional per-mode models, thermal safeguards and a local API.

**Topics :** `local-ai`, `llm`, `offline`, `llama-cpp`, `windows`, `vulkan`, `cuda`, `benchmark`, `privacy`, `open-source`, `python`, `react`

**Licence :** MIT pour NOMA ; licences distinctes pour les dépendances et modèles.

**Statut :** version expérimentale 0.3.1, Windows x64. La publication doit suivre les vérifications locales et préserver le README anglais déjà présent dans le dépôt.

## Proposition d’annonce

NOMA est un assistant local qui calibre votre ordinateur avant de choisir ses modèles. Le mode Automatique adapte l’effort à la question ; vous pouvez aussi tester et attribuer des alternatives compatibles à chaque niveau de réflexion. Les mesures de vitesse, chargement, mémoire et températures accessibles sont conservées sur la machine. Une API locale et un export de benchmarks complètent l’application.

Nous cherchons des retours reproductibles sur les portables modestes et à RAM partagée, ainsi que des évaluations de qualité en français, code et mécanique. Les premiers résultats sont préliminaires : nous ne revendiquons pas encore une supériorité universelle sur d’autres moteurs. NPU et macOS restent dans la feuille de route.

## Avant publication

- Relire README, protocole, résultats, licence et sécurité.
- Vérifier l’archive source préparée : aucun modèle, conversation, journal privé, clé, chemin de compte Windows ou binaire de test.
- Choisir le propriétaire et la visibilité du dépôt ; activer le signalement privé de sécurité si souhaité.
- Exécuter les vérifications CI et les essais sur plusieurs matériels avant de qualifier la release de stable.
- Publier après vérification des artefacts, de la branche distante et des limites annoncées dans le rapport de version. L'auteur a autorisé la publication ; les éléments encore non validés restent signalés comme expérimentaux.
