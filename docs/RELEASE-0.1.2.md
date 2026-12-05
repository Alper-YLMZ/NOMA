# NOMA 0.1.2 — installation Windows

Le setup inscrit désormais NOMA dans la liste des applications installées du compte Windows, avec son numéro de version, son icône, son dossier et une commande de désinstallation. Un lanceur et un raccourci de désinstallation sont disponibles dans le menu Démarrer. Les installations ne demandent pas de droits administrateur.

Lorsqu’une instance fonctionne encore, le setup interactif propose de la fermer proprement avant de mettre à jour. La suppression d’un raccourci ne ferme pas le processus. Le setup silencieux refuse de remplacer une instance active.

La désinstallation retire seulement les fichiers listés dans le manifeste de l’installation et les raccourcis correspondants. Elle conserve le dossier data (discussions, réglages, modèles) et les fichiers inconnus. Les chemins hors du dossier, les jonctions et les chemins dans data sont refusés avant toute suppression. Le désinstalleur exécute une copie temporaire de lui-même pour pouvoir retirer son exécutable installé ; cette petite copie reste dans le dossier temporaire Windows.

Tests isolés effectués : inscription Windows réelle, lecture du manifeste, refus des chemins hors installation et dans data, refus de réinstallation silencieuse sur instance active, fermeture par API locale authentifiée, mise à jour sans modification des données, désinstallation avec retrait des exécutables et de l’entrée de registre, conservation des fichiers inconnus et des données. Résultat : validation/windows-install-v012.json. Le setup et les exécutables ont été analysés par Defender sans nouvelle détection.

Les versions précédentes sans inscription Windows apparaîtront dans la liste après installation de 0.1.2. L’interface de NOMA reste une interface web locale ouverte dans une fenêtre de bureau ; le moteur et les modèles tournent localement. Ce changement ne la transforme pas en interface WinUI native.
