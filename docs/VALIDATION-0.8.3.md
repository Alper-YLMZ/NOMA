# NOMA 0.8.3 · Essais sur Windows x64

Le poste de validation utilise un Ryzen 7 5800X et une Radeon RX 6700 XT. Les essais utilisent des profils dédiés. Les résultats d’un poste ne préjugent pas des performances sur un portable.

## Sélection du niveau de réflexion

Dans Edge, 65 contrôles portent sur les cinq choix, les icônes et les explications, la sélection unique, les touches de navigation, la conservation du brouillon, les thèmes et les fenêtres étroites. Le contrôle des paramètres envoyés intercepte les réponses du service. Il vérifie le contrat de l’interface et ne mesure aucune performance de modèle.

Un essai distinct a fait fonctionner le service et le moteur réels. Deux formulations de la demande d’aide en maths ont déclenché une clarification locale en mode Instantané. L’interface de test a observé respectivement 0,35 et 0,34 seconde, dont une attente fixe de stabilisation de 0,22 seconde. Ces durées ne correspondent pas au débit d’un modèle.

Dans les deux conversations, un exercice avec une masse de 4 kg et une accélération de 3 m/s² a ensuite activé Réfléchi. Qwen3.5 9B avec Vulkan a donné 12 N. Les observations de bout en bout ont pris environ 25,5 et 25,4 secondes, chargement compris. La durée de génération affichée avoisinait 16 secondes. La deuxième réponse présentait le calcul sur une seule ligne au lieu des deux demandées. Ce test ponctuel permet de vérifier le routage, la valeur numérique et le rendu des formules.

## Installation et mise à jour

L’outil [SetupLayoutTests](../tests/SetupLayoutTests.cs) ouvre les formulaires Windows du programme compilé. Il contrôle l’accueil, les options, la progression et la fin du parcours pour une première installation et une mise à jour. Quatre largeurs et quatre échelles de mise en page simulées de 100 à 200 % donnent 128 vues. Les échelles sont injectées dans le calcul des dimensions. Il reste à vérifier le déplacement entre écrans physiques de résolutions différentes.

La [transaction d’installation](../tests/InstallTransactionTests.cs) est testée avec un échec provoqué après copie, une mise à jour réussie, un ancien fichier d’interface, un fichier étranger et des données personnelles fictives. Les [essais du paquet](../scripts/check_windows_release.ps1) contrôlent le lancement, les raccourcis et les deux choix de désinstallation. [Reproduire les vérifications](BUILD.md#verify-the-installer-on-windows).

## Studio et limites

Pendant le développement de la 0.8.1, sept projets ont été créés dans Studio avec Qwen3.5 9B et des composants locaux réutilisables. Ils couvrent un site, un stock, un calcul mécanique, une réservation Flask, un jeu sur grille, un fichier CSV et un registre de maintenance. Les exports ont réussi 173 contrôles fonctionnels dans Edge. Ce protocole ne mesure pas la capacité à générer librement n’importe quel projet.

Une modification isolée du JavaScript d’une ancienne application n’a pas rétabli le champ exigé par son serveur. Un contrôle a détecté le problème. Relisez les propositions et testez-les avant utilisation, même lorsqu’un autre modèle les a examinées.

La température CPU n’était pas exposée sur cette configuration. Il reste à élargir les essais physiques aux GPU intégrés, aux portables sur batterie et à d’autres pilotes. L’installateur est distribué sans signature Authenticode.

[Mesures antérieures de la série 0.8](VALIDATION-0.8.md) · [Protocole des benchmarks](BENCHMARKS.md)
