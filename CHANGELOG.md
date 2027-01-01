# Historique des versions

## 0.8.5 · Préversion Windows bilingue

- Choix du français ou de l’anglais dès le premier écran de l’installateur Windows. Le lanceur et la désinstallation reprennent la langue choisie.
- Par défaut, NOMA suit la langue d’affichage de Windows, avec l’anglais pour les langues autres que le français. Ce choix reste modifiable pendant le calibrage et dans Réglages → Général.
- Le changement de langue s’applique sans rechargement à l’assistant, aux réglages, aux documents, aux images et à Studio. Les discussions, le contenu des fichiers et les exercices d’évaluation restent dans leur langue d’origine.

## 0.8.3 · Préversion Windows

- L’installateur distingue une première installation d’une mise à jour. Il reprend le dossier existant et détaille la préparation, la copie et la création des raccourcis.
- Quatre vues redessinées avec le ruban violet de NOMA. Le contenu se réorganise avec la largeur et l’échelle de Windows.
- Les anciens fichiers JavaScript et CSS générés, identifiés dans le manifeste précédent, sont retirés pendant la mise à jour et restaurés si elle échoue.
- L’installateur et le ZIP écartent le composant ImageMath concerné par CVE-2026-137940. Les contrôles vérifient son absence après migration et la lecture des photos.
- Cette publication inclut les changements 0.8.0 à 0.8.2 décrits ci-dessous.

## 0.8.2 · Version locale

- Choix du niveau de réflexion dans le chat avec icônes, indications d’usage et navigation au clavier.
- Les libellés de niveaux dans le chat et les réglages partagent la même définition.
- Une réponse dont les statistiques de durée sont absentes reste lisible.

## 0.8.1 · Version locale

- Suivi des générations Studio, reprise des brouillons, vérifications des fichiers, composants locaux et tests Flask.
- Sélecteur d’espace, logo Studio, suivi du stockage, progression du calibrage et corrections des exports mathématiques.

## 0.8.0 · Candidate locale

- Fenêtre Windows WebView2, identité commune à la fenêtre et aux raccourcis, démarrage animé et accès depuis la zone de notification.
- Préchargement facultatif du modèle Instantané et classement fondé sur la correction et la durée de courtes tâches quotidiennes.
- Diagnostic matériel JSON privé après un essai, sonde GPU WDDM et état des fournisseurs de températures.
- Thème violet adaptatif au premier lancement, galerie de thèmes, réglages progressifs de densité et de taille de texte.
- Sélecteur NOMA / Studio, création depuis une discussion, prévisualisation HTML et Flask sur la boucle locale, journal et arrêt du serveur.
- Revue séquentielle des opérations à risque par des poids de modèles distincts, selon les modèles préparés et les ressources disponibles.

## 0.7.0 · Atelier de rédaction et création dans Studio

- Trois raccourcis alignés vers Rédaction, Images et Studio.
- Mise en forme du document avec police, taille et alignement conservés dans le brouillon et les exports.
- Proposition de rédaction ou de réécriture locale dans l’éditeur, avec comparaison avant application au passage choisi.
- Création de fichiers depuis un projet Studio vide et lecteur 2D isolé pour les jeux sur grille.

## 0.6.0 · Calibrage complet et Studio local

- Calibrage rapide et complet, reprise des essais terminés et mesures séparées par modèle, protocole et moteur.
- Premier texte visible, profils de consommation et réduction du coût de lecture des résultats.
- Terminal Studio Python/WASI et JavaScript/QuickJS, permissions par projet, relecture indépendante, commandes de test, révisions et export Git.
- Compilation locale JS/TypeScript, reprise des tâches Studio et pièces mathématiques éditables dans Word.
- Galerie Images facultative avec diffusion locale et vérification des empreintes des modèles et bibliothèques.
- Installation par étapes avec progression de la copie, restauration et vérification des raccourcis.
- Comparaison locale reproductible et limites détaillées dans le [bilan de validation](docs/VALIDATION-0.6.md).

## 0.5.0 — Discussions Studio, routage et installation

- Historique des discussions du Studio par projet, avec reprise d’une tâche précédente.
- Les demandes d’aide sans énoncé déclenchent une question de précision en mode Automatique. Pour un exercice en mode Réfléchi automatique, le budget de réflexion interne tient compte du débit de la machine.
- Si un modèle termine son raisonnement sans afficher de réponse, NOMA tente une réponse directe une fois.
- Texte de l’interface agrandi et installateur repensé pour les écrans à forte mise à l’échelle.
- Le désinstalleur conserve les données par défaut. La suppression des données est proposée avec confirmation.
- Le setup retrouve la dernière installation enregistrée et vérifie que les raccourcis pointent vers le lanceur installé.

## 0.4.1 — Analyse et révisions dans le Studio

- Analyse locale avec un plan réutilisable pour une demande de modification.
- Revue colorée par fichier et application partielle des propositions.
- Historique restaurable, filtre du projet, import de dossiers et raccourci d’enregistrement.
- Extensions déclaratives versionnées, trois procédures intégrées et import de manifestes local.
- Vues du Studio avec transitions brèves et respect de la préférence de réduction des animations.

## 0.4.0 — Web, Documents et Studio

- Recherche Web parallèle avec délais bornés, tri par sujet et sources consultables. Documentation Python, index des versions Node.js et flux d’actualité disponibles selon la question.
- Brouillon Markdown enregistré sur l’appareil, export Word éditable et PDF paginé, lecture locale d’extraits PDF et DOCX. La lecture exige du texte sélectionnable dans les PDF.
- Studio de développement local avec fichiers sélectionnés, propositions relues avant application, vérification statique Python et JSON, annulation et export ZIP.

## 0.3.2 — ergonomie et essais de mécanique

- Ruban redessiné sur un contour commun, exports Windows et logo de l’application issus du SVG de référence.
- Nouvel accueil, exemples de départ, bibliothèque compacte et choix d’effort dans le champ de saisie.
- Réglages avec repères visuels. Les contrôles changent de palette sans passer par des couleurs intermédiaires difficiles à lire.
- Seize contrôles approfondis, dont six en mécanique, et consultation des réponses attendues. La réflexion est mesurée sur les modèles compatibles.
- Le routage reconnaît davantage de demandes de mécanique et conserve le choix habituel quand tous les modèles échouent aux contrôles de la catégorie.

## 0.3.1 — thèmes, classement et détection GPU, 5 décembre 2026

- Douze palettes supplémentaires, logo vectoriel adaptatif ou monochrome et correction d'une course lors du changement rapide de thème.
- Titres courts générés localement après trois messages utilisateur ; renommages manuels conservés.
- Propositions de classement modifiables avant validation et dossiers classés manuellement protégés.
- Découverte GPU Windows via DXGI, avec mémoire dédiée et capacité partagée distinguées ; empreinte de calibrage conservée.
- Audit local de LibreHardwareMonitor et PawnIO : aucun pilote ou binaire tiers ajouté au setup.

## 0.3.0 — première étape de refonte locale, 5 décembre 2026

- Chat dimensionné autour de la fenêtre, saisie ancrée et modes compacts ; défilement respectant la relecture.
- Paramètres navigables et recherchables ; apparence indépendante, profil facultatif enrichi et désactivable.
- Century Gothic, navigation des dossiers plus discrète, identité vectorielle et ICO multi-résolutions.
- Moniteur temporel avec statistiques complètes, capteurs identifiés et historique borné ; fournisseur AMD persistant et sorties vidéo regroupées par adresse PCI.
- Régulation conservant le verrou thermique du composant concerné lors d'une perte de capteur, entre chargements et générations.
- Essais approfondis par catégorie, résultats détaillés, courbes enregistrées, cache explicite et tests ciblés d'un moteur.
- Choix multicritère du moteur, exploitation de catégories mesurées pour le routage et calcul rationnel local sans modèle.
- Édition/régénération dans une discussion dérivée ; continuation de blocs de code ouverts et garde contre les segments répétés.
- Parcours photo dédié avec stockage et retrait du complément ; remplacement Windows avec restauration des fichiers en cas d'échec.
- Cette étape ne livre ni LibreHardwareMonitor/PawnIO, ni WebView2, NPU ou NOMA Developer. Voir le rapport de version pour les limites.

## 0.2.2 — version expérimentale préparée le 5 décembre 2026

- Diagnostics consultables depuis une ancienne réponse, même après plus de 100 générations.
- Chargement, actualisation et erreurs des diagnostics explicitement affichés ; motifs de fin traduits.
- Une écriture de journal bloquée ne peut plus retenir indéfiniment la fin d’une réponse. Un journal actif désigné est protégé de la purge.
- Validation renforcée des messages reçus et suppression d’une donnée de rafraîchissement visuel de l’historique.
- Les opérations arithmétiques courtes sont reconnues plus largement par le routage automatique, y compris les additions et formulations françaises.
- Export des sources renforcé, contrôles de publication et fichiers communautaires GitHub.

## 0.2.1 — 5 décembre 2026

- Formules LaTeX locales avec KaTeX, y compris les formules en ligne.
- Génération jusqu’à la fin du modèle, avec reprise à saturation de contexte.
- Réduction de cadence et attente de refroidissement avec reprise, sans échéance de pause.
- Journaux locaux détaillés par génération, compteurs du moteur et export compressé.

## 0.2.0 — 4 décembre 2026

- Alternatives de modèles par niveau, essai avant activation et retour à la sélection automatique.
- Benchmarks persistants, profil de ressources et températures selon les sondes disponibles.
- Documentation open source et validation des moteurs CPU/Vulkan sur la machine de développement.

Les essais matériels décrivent les machines testées ; ils ne constituent pas une garantie de compatibilité universelle.
