# Audit local après les alertes Defender — 3 décembre 2026

## Conclusion et limites

Aucun comportement malveillant n’a été identifié dans les sources examinées. Les poids GGUF, les fichiers natifs de llama.cpp et les bootloaders PyInstaller installés correspondent à leurs distributions publiées. Cela rend plausible une détection heuristique de l’empaquetage, mais **ne prouve pas** que les deux fichiers en quarantaine étaient des faux positifs. Ils n’ont été ni restaurés ni exécutés après leur détection, ni envoyés à un service tiers.

La livraison utilise désormais un lanceur .NET dont les sources sont dans `setup/Launcher.cs`, les sources Python lisibles et un runtime Python officiel non modifié. Les fichiers signalés ne sont pas inclus dans cette distribution. L’analyse est un audit de code, de provenance et d’état Defender ; ce n’est ni une expertise forensique du PC entier ni une analyse dynamique indépendante des échantillons quarantainés.

## Détections observées

Heures de Paris, d’après les événements Defender 1116 et 1117 :

| Heure | Fichier du projet | Détection | Action |
| --- | --- | --- | --- |
| 21 h 36 | `release/NOMA-Setup.exe`, ancienne construction PyInstaller | Trojan:Win64/Malgent!MSR | Quarantaine réussie, erreur 0 |
| 21 h 47 | `build/app/NOMA/NOMA.exe`, nouvelle tentative de construction PyInstaller | Trojan:Win64/Malgent!MSR | Quarantaine réussie, erreur 0 |

Defender indiquait `IsActive=false`, `DidThreatExecute=false`, et aucune action supplémentaire requise pour ces détections. Ce dernier champ ne signifie pas qu’aucun exécutable de développement n’avait jamais été lancé : des constructions antérieures non signalées avaient servi aux essais de l’application. Les alertes peuvent disparaître de la notification après la mise en quarantaine ; les événements restent présents dans l’historique.

La protection temps réel, le service antimalware et l’antivirus étaient actifs. Aucune exclusion, désactivation, restauration ou règle de pare-feu n’a été ajoutée. Le scan personnalisé du dossier NOMA s’est terminé à 21 h 50 (événement 1001, après le démarrage 1000 à 21 h 50), sans nouvelle détection observée. La nouvelle distribution a ensuite fait l’objet d’un second scan ciblé, également sans nouvelle détection active observée.

## Modèles effectivement téléchargés

Les trois fichiers complets ont été relus et leurs SHA-256 recalculés. Chaque empreinte correspond à la fois au manifeste NOMA et aux métadonnées Hugging Face de la révision précise référencée :

| Fichier | SHA-256 |
| --- | --- |
| Qwen3.5-9B-Q4_K_M.gguf | `03b74727a860a56338e042c4420bb3f04b2fec5734175f4cb9fa853daf52b7e8` |
| Ministral-3-3B-Instruct-2512-Q4_K_M.gguf | `fd46fc371ff0509bfa8657ac956b7de8534d7d9baaa4947975c0648c3aa397f4` |
| mmproj-ministral3b-F16.gguf | `5ddb0f568242657aa527c6dadafd5d0fd55438d68d7b40830dc502b8d7231b88` |

Ces conversions GGUF proviennent des dépôts **Unsloth** identifiés dans `backend/catalogue.json` et `backend/vision.py`. Il ne s’agit pas de téléchargements directs des poids originaux des éditeurs ; cette distinction de provenance est explicite. Aucun script, dépôt Git ou code Python fourni avec ces modèles n’a été exécuté. Le GGUF est un fichier de données lu par un moteur natif : cela ne constitue pas une garantie absolue contre une faille du lecteur ou un comportement indésirable du modèle, mais les fichiers correspondent aux versions attendues et ne sont pas les fichiers visés par les alertes observées.

Le téléchargement incomplet du modèle 4B reste un fichier `.part` dans le dossier de développement. Il n’a pas été chargé, ni inclus dans la distribution ou le cache de l’installation.

## Moteur et chaîne de construction

- Les archives CPU et Vulkan de llama.cpp **b12969** ont été récupérées depuis `ggml-org/llama.cpp`. Leurs SHA-256 correspondent aux empreintes publiées dans la release GitHub et au catalogue.
- **103 exécutables et DLL** extraits ont été comparés octet pour octet par SHA-256 aux membres de ces archives : aucune différence.
- Les quatre bootloaders du PyInstaller 6.6.0 préexistant ont été comparés à la wheel officielle PyPI ; les quatre correspondent. La wheel elle-même correspond à son SHA-256 PyPI. Les fichiers quarantainés n’ont pas été extraits de la quarantaine pour comparaison.
- La nouvelle distribution utilise **Python 3.13.17** : l’archive correspond au SHA-256 du manifeste officiel Python.org, `0ba1ee4bfcbdc3a559d27e2e9ce76d04a7839947a23f46375872c755c0d463b8`.
- Les signatures Authenticode de `python.exe`, `pythonw.exe` et `python313.dll` sont **valides**, avec le signataire **Python Software Foundation**.
- Les wheels psutil 7.2.2 et Pillow 13.0.0 sont vérifiées par les SHA-256 publiés sur PyPI. Elles sont extraites sans exécuter de script d’installation.

Les détails reproductibles se trouvent dans `scripts/audit_artifacts.py`, `scripts/build_transparent.py`, `validation/provenance-audit.json` et `release/clean/NOMA/vendor-manifest.json`.

## Audit des sources

Les appels système, téléchargements, accès fichiers, manipulations du registre et écoutes réseau ont été examinés :

- Le registre est consulté pour lire le CPU et les informations du pilote graphique ; aucune écriture de registre n’est présente dans la détection matérielle.
- Les commandes de capteurs PowerShell sont fixes, limitées aux classes de température connues, avec timeout. Elles ne contiennent pas de texte fourni par le modèle.
- Le moteur est lancé avec une liste d’arguments, sans shell. Le Job Object Windows sert à fermer son processus si NOMA se termine ; il n’injecte pas de code dans un autre processus.
- Aucun mécanisme de lecture des mots de passe, navigateurs, portefeuilles, presse-papiers en arrière-plan, ni de persistance au démarrage ou de tâche planifiée n’a été trouvé.
- Le setup copie les fichiers dans le compte utilisateur et crée un raccourci Bureau. Il ne modifie ni service système, ni pilote, ni antivirus, ni pare-feu.
- L’interface et le moteur écoutent sur loopback. L’API LAN est distincte, désactivée par défaut, activée explicitement et protégée par clé. Elle est désactivée après les essais.
- Les conversations restent dans SQLite local. La recherche Web optionnelle transmet la question au fournisseur de recherche lorsque l’utilisateur l’active ; aucun service distant de génération n’est utilisé.
- Les actions du modèle sont limitées à une proposition de rangement des discussions. Aucun exécuteur de commandes ou accès arbitraire au PC n’est exposé au modèle.
- Le Markdown est nettoyé par DOMPurify ; les images externes des réponses sont retirées et une CSP limite les ressources.

Limites relevées : la base SQLite et la clé API locale ne sont pas chiffrées, les appels LAN utilisent HTTP, la provenance n’équivaut pas à une analyse sémantique de tous les modèles, et les fichiers du runtime ne sont pas tous revérifiés à chaque réponse. La V1 suppose un compte Windows et un réseau local de confiance.

## Dépendances et correctifs

L’audit npm initial signalait six entrées vulnérables dans la chaîne de construction, principalement des risques de déni de service, de lecture de source maps ou de serveur de développement. Ce constat est distinct de la détection Trojan : il ne démontre ni exploitation ni infection. Les mises à jour compatibles ont été appliquées et Vite a été fixé à 6.4.6. **L’audit npm final ne signale plus de vulnérabilité connue.**

Pillow 10.2.0, présent dans l’environnement de développement initial, n’est plus utilisé dans la nouvelle distribution, qui embarque Pillow 13.0.0. Le Python global de l’utilisateur n’a pas été modifié. Le paquet PyInstaller préexistant n’a pas été supprimé ; il ne fait plus partie de la livraison.

## Vérifications fonctionnelles de la nouvelle distribution

- 34 tests passent avec le Python 3.13.17 et les dépendances réellement embarqués.
- Réponse progressive et sélection Automatique testées.
- Image rouge reconnue comme « Rouge » par le modèle visuel, via le chemin complet de l’application.
- Proposition de dossiers générée par le modèle ; renommage, épinglage et rangement vérifiés dans l’interface et par les tests.
- API : clé absente/invalide refusée (401), streaming, réponse non streaming et révocation de l’ancienne clé vérifiés.
- Recherche Web optionnelle : récupération de sources et génération locale vérifiées.
- Setup .NET installé dans le compte utilisateur avec code retour 0 ; setup et raccourci présents sur le Bureau. L’installation neuve conserve le benchmark obligatoire. Le cache vérifié a été réutilisé par liens physiques, sans dupliquer les poids ni transférer le profil personnel des tests.

## Sources de référence

- [Documentation PyInstaller sur les faux positifs liés aux bootloaders](https://pyinstaller.org/en/stable/bootloader-building.html)
- [Microsoft : identifier et traiter les faux positifs, sans présumer qu’une alerte en est un](https://learn.microsoft.com/en-us/defender-endpoint/defender-endpoint-false-positives-negatives)
- [Versions Windows officielles de Python](https://www.python.org/downloads/windows/)
- [Release officielle llama.cpp b12969](https://github.com/ggml-org/llama.cpp/releases/tag/b12969)
