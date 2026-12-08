# NOMA · Un assistant local qui calibre son effort

NOMA est une application Windows qui aide à utiliser des modèles de langage sur son propre ordinateur. Au premier lancement, elle examine les ressources disponibles et mesure le fonctionnement des modèles compatibles. Ensuite, elle adapte le modèle et le niveau de réflexion à la demande. Les réponses, l’historique et les mesures restent sur l’appareil.

## Ce que montre le projet

- **Interface.** Un parcours guidé de la configuration à la première réponse, puis un espace de chat avec historique, dossiers, Markdown, formules et blocs de code.
- **Développement.** React et Vite pour l’interface, Python et SQLite pour le service local, un lanceur .NET et llama.cpp pour l’inférence sur les moteurs compatibles.
- **Mesure.** Le débit et le délai avant le premier token sont présentés séparément de la réussite des exercices. Le détail donne la réponse, l’attendu et les conditions du test.
- **Adaptation.** La mémoire disponible, la batterie et les températures accessibles influencent la cadence. Le mode Automatique annonce son choix avant la génération.

## Démonstration courte

1. Montrer l’accueil et ouvrir une discussion avec le raccourci de résolution.
2. Poser un problème de mécanique simple et observer l’annonce du mode Automatique.
3. Ouvrir **Réglages → Calibrage et essais**, comparer deux modèles sur le même moteur, puis examiner un exercice réussi et un exercice raté.

## Pistes pour la suite

- Afficher une comparaison côte à côte entre deux essais de même protocole, avec exactitude, délai et débit.
- Donner une place plus visible au modèle retenu et à la raison de son choix, en particulier lors d’un changement entre deux réponses.
- Concevoir une page d’accueil GitHub avec une courte vidéo réalisée sur un profil de démonstration et des captures sans données de la machine.

Projet expérimental sous licence MIT. La couverture matérielle et les résultats comparatifs restent à valider sur plusieurs machines.
