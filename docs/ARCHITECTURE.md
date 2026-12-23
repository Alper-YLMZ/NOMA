# Architecture de NOMA

## Composants de la version 0.6

Le service Python orchestre le catalogue, les processus llama.cpp, la régulation des ressources et le stockage SQLite. React présente les conversations, les profils et le banc de mesure. Chaque projet Studio possède des révisions, un niveau de permission, une proposition en attente et un point de reprise. Les modifications restent dans sa copie de travail. Le travail de validation s’effectue dans deux environnements invités distincts. [Guide Studio](WORKSPACES.md)

Le précontrôle d’intégrité vérifie les poids, les projecteurs et les bibliothèques exécutables des moteurs à partir des empreintes officielles épinglées. Les contrôles réussis sont réutilisés pour des fichiers inchangés pendant la session. Le script `scripts/pin_runtime_files.py` régénère le manifeste des binaires à partir des archives complètes validées.

## Frontière locale

Le client React est construit avec Vite puis servi par Python sur `127.0.0.1`, avec un port libre. Il ne communique qu’avec l’API de la même origine. Le moteur llama.cpp écoute sur un autre port loopback, protégé par une clé aléatoire que le client ne reçoit jamais. Une session HTTP locale, un en-tête spécifique, le contrôle d’Origin et le contrôle de Host protègent l’API contre les requêtes provenant d’un autre site et le rebinding DNS. Il n’y a pas de CORS permissif.

Les réponses Markdown sont nettoyées avec DOMPurify. Les images distantes sont retirées : un texte généré ne doit pas provoquer de requête de suivi. Une politique CSP interdit le chargement de scripts et de ressources distants. La V1 suppose néanmoins un compte Windows de confiance : elle ne protège pas contre un autre programme malveillant déjà exécuté sous ce compte.

Le moteur d’images facultatif utilise son propre processus stable-diffusion.cpp et la même admission de ressources que les autres travaux exclusifs. Il libère le moteur de texte, vérifie les empreintes des trois poids et des bibliothèques, réencode le PNG pour retirer les métadonnées et rend la main au service. Le compilateur esbuild fonctionne dans un Worker local avec des entrées en mémoire et des imports relatifs au projet.

## Modules

| Module | Responsabilité |
| --- | --- |
| `noma.py` | Démarrage, verrou d’instance, fenêtre Edge, arrêt |
| `backend/hardware.py` | Détection en lecture seule et règles d’admission mémoire |
| `backend/routing.py` | Usages et routage des questions entre modèles installés |
| `backend/catalogue.json` | Manifestes figés, tailles, licences, empreintes et URLs |
| `backend/downloads.py` | Reprise HTTP, espace disque, SHA-256, extraction contrôlée |
| `backend/engine.py` | Processus unique, limites de contexte, génération SSE et garde mémoire |
| `backend/process_guard.py` | Fermeture du moteur si le processus Windows parent disparaît |
| `backend/service.py` | Préparation asynchrone, profil, comparaison CPU/Vulkan, déchargement |
| `backend/storage.py` | SQLite ; requêtes paramétrées, transactions et connexions par opération |
| `backend/server.py` | API HTTP locale et fichiers statiques |
| `src/` | Interface française et états de préparation/conversation |

## Choisir sans tout télécharger

En parcours complet, `calibration.py` énumère les couples modèle/moteur admissibles, compare les résultats de deux protocoles et produit quatre recommandations. Les observations sont persistées séparément du profil. Le parcours rapide garde la stratégie suivante. Les règles évaluent d’abord la mémoire totale et disponible, la VRAM connue, l’alimentation et l’usage. Elles choisissent une référence du catalogue, puis exécutent une petite mesure réelle. Un modèle de secours n’est téléchargé que si le précédent échoue ou passe sous le seuil de confort. Les GPU puissants peuvent justifier un petit modèle de rédaction supplémentaire pour éviter de mobiliser le modèle de raisonnement lors des échanges courants.

Le routage ne prétend pas résoudre sémantiquement toute question. Il utilise le niveau demandé, la longueur du message et des indices explicites (code, calcul, synthèse). Le modèle principal est conservé pour les questions exigeantes. Un seul modèle reste chargé, pour limiter la consommation mémoire. Changer de profil peut donc inclure un temps de chargement.

## Durées et ressources

Le nombre de threads CPU laisse une marge au système. Le contexte est borné. La génération normale continue jusqu’à la fin du modèle ou l’arrêt utilisateur ; un garde surveille la mémoire disponible et arrête le moteur en cas de pression persistante. Le benchmark lui-même est limité à une courte génération, sans boucle de charge soutenue. Le moteur est déchargé après cinq minutes d’inactivité.

## Améliorations avant une publication plus large

- Validation sur de vrais portables de 4/8/16 Go, plusieurs pilotes GPU et Windows 10.
- Jeux d’évaluation français, code et synthèse pour comparer la qualité des modèles, pas uniquement leur vitesse.
- Historique de calibrage par combinaison matériel/pilote/moteur, thermométrie quand une API fiable existe, prise en compte plus fine de l’énergie.
- Plus de finesse de routage, tests d’interface automatisés et tests de compatibilité de chaque template de modèle.
- Signature de la distribution, mises à jour explicites et audit des dépendances avant publication.


## Profils personnalisables et mesures persistantes

`model_policy.py` réalise l’admission mémoire et les choix par niveau. `backends.py` prépare la liste de moteurs à essayer : CPU/Vulkan, CUDA sur NVIDIA, ROCm/SYCL si un runtime optionnel est déjà prêt. Les manifestes épinglent aussi les bibliothèques CUDA nécessaires ; aucun toolkit système n’est installé.

`benchmarks.py` exécute une suite figée, mesure les ressources du seul moteur et enregistre le rapport dans une table SQLite distincte. La sélection manuelle n’est engagée qu’après réussite d’un essai de fonctionnement ; le petit score numérique reste une donnée séparée. Les rapports sont filtrés par empreinte matérielle et version de runtime pour les décisions. L’export retire l’empreinte et n’inclut pas les tables de discussions.

La thermométrie relit les sondes au maximum toutes les cinq secondes ; un échec efface les anciennes valeurs correspondantes. `sensor_probe.py` isole les appels de lecture du pilote AMD dans un processus enfant borné à trois secondes. `gpu_memory.py` utilise les compteurs Windows WDDM du processus d’inférence. Ces modules n’installent pas de pilote et ne modifient pas de fréquence, ventilateur ou tension.

Le garde de génération peut suspendre le processus llama.cpp appartenant à NOMA. Le contexte est conservé en RAM/VRAM, sans échéance de pause. Une hystérésis thermique permet la reprise après refroidissement ; une pression mémoire critique arrête la génération pour protéger le système. Une forte charge CPU externe est estimée sans lire les noms ou contenus des autres applications. La fermeture reprend d’abord un moteur suspendu, puis le termine proprement.

Les tâches de préparation n’annoncent leur fin qu’après arrêt du moteur et libération des verrous. Le client et l’API développeur passent par le même routage et les mêmes garde-fous.

## Refonte 0.3.0

`SettingsWorkspace` sépare les catégories et monte le moniteur uniquement à son ouverture. `ResourceMonitorView` ne sonde plus quand le document est caché et annule son suivi lors du démontage. Le statut général est relu toutes les cinq secondes au repos, deux pendant une génération et quinze quand la fenêtre est cachée. Le rendu Markdown est mémorisé et les fragments longs sont rafraîchis moins souvent.

`telemetry.py` conserve une série bornée, sépare les sondages de pilotes de l’échantillonnage CPU/RAM et expose `/api/resources`. `sensor_worker.py` gère l’enfant AMD persistant ; `thermal.py` partage l’état de régulation entre chargements et réponses. `benchmark_cases.py` définit les petits contrôles objectifs, `benchmark_policy.py` résume et classe les mesures, `calculator.py` évalue un AST arithmétique restreint en rationnels. Le terminal Studio possède ses propres environnements d’exécution isolés.

L’API de préférences valide avant écriture et fusionne les réglages partiels. L’édition/régénération crée une discussion dérivée, sans supprimer l’historique précédent. La cartographie Graphify est un outil local de développement, exclu de la distribution.

## Desktop lifecycle and Studio preview

NOMA.exe owns the WinForms window, notification icon and local backend process. After the backend announces a loopback session for the expected process, WebView2 opens that origin with no native scripting bridge. Closing the window hides it. Reopening retains drafts and active Studio tasks, while Quit shuts down the service. In headless mode the launcher waits directly for the backend.

The preview manager snapshots a Studio revision and checks both authorization and review before binding its loopback relay. Static assets come from that snapshot. Flask runs inside Python WebAssembly in a restricted Deno child. The relay uses a separate origin, per-launch URL and browser sandbox. Changing project permissions or quitting stops the corresponding process. Downloads for this pack are explicit and integrity-checked.
