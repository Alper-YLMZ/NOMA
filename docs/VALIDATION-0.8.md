# Validation de NOMA 0.8.0 sur Windows x64

## Poste et méthode

Les mesures ont été effectuées sur le Ryzen 7 5800X équipé d’une Radeon RX 6700 XT. Les essais ont utilisé des profils locaux jetables et les poids GGUF vérifiés. Aucune conversation personnelle n’a servi de donnée de test. L’installation existante de l’utilisateur a été conservée.

## Démarrage et calibrage

| Essai | Observation |
| --- | --- |
| Premier texte visible, trois lancements par version | Médiane de 8,11 s en 0.7.0 et de 2,39 s en 0.8.0. La question a été envoyée huit secondes après le démarrage, avec profil et modèle identiques et préchargement activé pour 0.8.0. Les six réponses ont donné 12. |
| Deux échanges courts à chaud | Qwen3.5 2B sous Vulkan a terminé en 0,102 s en médiane et Qwen3.5 4B en 0,188 s. Les deux modèles ont réussi les deux consignes. SmolLM2 1.7B et Qwen3.5 0.8B ont échoué aux deux. Granite 3.3 2B en a réussi une. |
| Trois problèmes de raisonnement | 1/3 pour Qwen3.5 2B et 2/3 pour Qwen3.5 4B. Entre ces candidats, Instantané et Confort ont retenu le 2B, Réfléchi et Approfondi le 4B. |
| Premier calibrage rapide du poste fixe | Le parcours complet du premier calibrage rapide, avec les fichiers déjà en cache, a enregistré cinq mesures et son rapport matériel. Sur ce parcours le 9B a été retenu aux quatre niveaux. Il a réussi 5/5 contrôles directs et 1/3 problèmes de raisonnement. |
| Sources thermiques | ADL et WDDM ont relevé 44 °C sur le GPU et ADL a relevé 51 °C au point chaud. La température CPU est restée indisponible. |
| Repos en arrière-plan | Sur 10 secondes fenêtre fermée et préchargement désactivé, environ 0,04 % du CPU total. La somme des working sets de l’arbre de processus était de 427 Mio. Cette somme peut compter plusieurs fois la mémoire partagée. |

Le rapport JSON a été vérifié sur un benchmark exécuté, puis sur sa réutilisation. La date de mesure d’origine est conservée. Le contrôle a recherché un marqueur personnel synthétique et le nom du compte Windows dans le rapport. Le diagnostic matériel est accessible localement dans les paramètres.

## Studio et API

- Dans la fenêtre Windows, une discussion neuve a produit un site en trois fichiers. Après application de la proposition, Edge a chargé HTML, CSS et JavaScript. Le clic sur le bouton a fait passer le compteur de 0 à 1. Studio complète les scripts et feuilles de style référencés mais omis par le modèle, ou signale l’échec.
- Un projet Flask de test a servi une page et un lien construit avec url_for. Dans Edge, le lien a ouvert la route qui double 21 et a affiché 42. Révoquer les permissions a arrêté le serveur.
- L’API a produit des réponses en mode normal et SSE après fermeture de la fenêtre. Un changement effectif de poids du 4B au SmolLM2 1.7B a été observé. Une génération concurrente a reçu HTTP 429. Les lectures simultanées de la liste des modèles ont abouti. Après rotation, l’ancienne clé a reçu HTTP 401 et la nouvelle a été acceptée. Le lanceur a rouvert la fenêtre et Quitter a arrêté le service.
- Sur huit modifications de code étiquetées, le vérificateur indépendant 2B a accepté les quatre correctes et signalé trois des quatre incorrectes. Il a accepté une formule erronée d’énergie cinétique. Avec le premier protocole, il signalait une seule des quatre erreurs. L’ajustement du protocole a été évalué sur les mêmes exemples. Une évaluation à l’aveugle plus large reste nécessaire.
- Dans un projet multifichier valide avec deux vérificateurs, le 2B a accepté et Granite 2B a demandé une révision injustifiée. Le désaccord a été conservé et l’opération suspendue. Une revue de modèle ne remplace ni les tests ni les permissions.

## Interface et distribution

- Les 16 thèmes ont été essayés aux deux extrêmes de densité dans Edge à 125 %. La hauteur de la ligne de discussion est passée de 34 à 52 pixels CSS. Le menu est resté à l’intérieur de la ligne dans les 32 configurations. La case de réutilisation des mesures se trouvait à 9 pixels du texte, avec un écart vertical de 0 pixel entre leurs centres.
- Le texte de l’aperçu a suivi le curseur jusqu’à 21 pixels. Le thème violet a suivi le changement simulé du thème système dans WebView2. L’icône de la fenêtre et l’identité du raccourci ont été vérifiées dans Windows. Le splash natif a été capturé sur un écran à 120 DPI.
- L’installation neuve, la mise à niveau depuis 0.7.0, l’entrée de désinstallation Windows, le raccourci du menu Démarrer et les deux parcours de désinstallation ont été exercés sur des installations temporaires. La migration a conservé une conversation, un modèle, un projet et une préférence de test. La restauration après échec a été testée séparément.
- Les contrôles automatisés comprennent 126 tests Python, 28 tests d’interface et de bibliothèques JavaScript, 4 tests du worker et les contrôles de format, de lint et de contenu des sources.

## Points restant à valider

Le portable HP OmniBook X Flip 16, les capteurs de la machine où toutes les valeurs étaient absentes, les GPU Intel et NVIDIA et le déplacement entre écrans physiques de DPI distincts demandent des essais matériels supplémentaires. Un processeur sans capteur lisible continue d’être signalé comme tel. La version utilise WebAssembly pour Flask et des commandes Studio contrôlées. Les chaînes de compilation natives arbitraires, les dépendances pip ou npm libres et l’exposition réseau d’un serveur Studio restent hors du périmètre validé. L’installateur est non signé.
