# NOMA 0.6.0 · validation locale

Les mesures ci-dessous proviennent d’un seul PC Windows x64 équipé d’un GPU AMD. Les essais utilisent des questions publiques et des données de projet synthétiques. Les conversations privées et les exports bruts de machine restent hors de la distribution.

## Calibrage complet sur le poste fixe

Sur un Ryzen 7 5800X et une Radeon RX 6700 XT de 12 Go, les 13 modèles admis ont terminé les deux protocoles sur CPU et Vulkan. Cela représente 26 couples modèle/moteur, 52 séries et 780 générations. Chaque série rapide contient trois questions notées et une sonde de rédaction. Chaque série étendue en contient 25 et une sonde de rédaction. Le fichier CSV fournit les 52 mesures retenues. Une cellule vide indique un capteur indisponible. [Résultats complets](../benchmarks/results/desktop-0.6.0.csv)

| Niveau recommandé | Modèle sous Vulkan | Score du protocole | Délai moyen avant le premier texte visible | Durée de la série |
| --- | --- | ---: | ---: | ---: |
| Instantané | Qwen3.5 2B | 2/3 | 0,075 s | 2,516 s |
| Confort | Qwen3.5 9B | 3/3 | 0,225 s | 5,329 s |
| Réfléchi | Qwen3.5 4B | 19/25 | 4,087 s | 110,281 s |
| Approfondi | Qwen3.5 4B | 19/25 | 4,087 s | 110,281 s |

Le pilote AMD a signalé un maximum de 70 °C et de 186 W pour le GPU. La température CPU était indisponible. Une première passe a rencontré un téléchargement interrompu et des délais trop courts sur CPU. Le téléchargement partiel a repris et le nouveau passage a réutilisé les mesures valides.

## Essais pilotes avant le calibrage complet

| Poids et moteur | Protocole | Réponses au format demandé | Durée totale, chargement compris |
| --- | --- | ---: | ---: |
| Ministral 3B Q4_K_M, Vulkan | rapide | 0/3 | 4,66 s |
| Ministral 3B Q4_K_M, CPU | rapide | 1/3 | 6,58 s |
| Qwen3.5 9B Q4_K_M, Vulkan | rapide | 3/3 | 8,02 s |
| Qwen3.5 9B Q4_K_M, CPU | rapide | 3/3 | 15,06 s |
| Ministral 3B Q4_K_M, Vulkan | approfondi | 6/25 | 10,16 s |
| Qwen3.5 9B Q4_K_M, Vulkan | approfondi | 20/25 | 183,91 s |

Une sonde de rédaction non notée est incluse dans chaque durée. Le score strict pénalise notamment les réponses données dans un autre format. Il évalue mal des explications libres. Les deux protocoles ont des budgets de génération différents.

### Comparaison avec LM Studio et Ollama

Même fichier Ministral 3B Q4_K_M, même machine, fenêtre de contexte de 4096 tokens et même série de questions sur une API locale. Trois répétitions avec ordre déterminé par graine, sans préchauffage préalable, et paramètres d’échantillonnage propres à chaque produit.

| Produit | Requêtes achevées | Réponses au format demandé | Somme des temps muraux | Médiane par requête |
| --- | ---: | ---: | ---: | ---: |
| NOMA, niveau instantané fixé | 12/12 | 1/9 | 5,22 s | 0,149 s |
| LM Studio | 12/12 | 2/9 | 8,42 s | 0,399 s |
| Ollama 0.40.21 | 12/12 | 2/9 | 8,95 s | 0,156 s |

Sur cet essai NOMA répond plus vite et réussit une question notée de moins. L’échantillon ne permet pas de classer les produits par intelligence générale, consommation ou performance sur portable. Le script `scripts/compare_local.py --help` permet de répéter le protocole sur une API loopback compatible de NOMA, LM Studio ou Ollama. Le répertoire de sortie doit déjà exister. Pour NOMA, configurez la clé du serveur testé dans la variable de processus `NOMA_COMPARISON_KEY`.

### Relecture Studio

Avec deux modèles locaux distincts, le vérificateur a accepté une proposition correcte en 3,23 s, demandé une révision pour une opération arithmétique erronée en 1,20 s et accepté en 3,05 s un correctif écrit par le modèle principal. Ces trois observations vérifient la chaîne de relecture. Elles ne mesurent pas la capacité à détecter une vulnérabilité ou une régression inconnue.

La commande intégrée `test-python` a d’abord reçu un refus imprécis du vérificateur. Après avoir précisé dans le protocole de revue le sens des commandes intégrées, un nouvel essai a donné une justification ciblée sur `power.py` et `test_power.py`. Le test a ensuite réellement tourné dans CPython/WASI, avec son résultat et l’avis du second modèle enregistrés. Une revue défavorable peut encore bloquer du code correct.

Une série distincte de huit propositions étiquetées couvre quatre calculs et leurs quatre variantes erronées. Le vérificateur indépendant Qwen3.5 4B a refusé les quatre erreurs et accepté deux solutions correctes sur quatre. Médiane de revue 1,09 s sur ce poste. Les deux faux refus sont une limite concrète pour les opérations autonomes. Une variante du prompt a accepté les quatre solutions correctes mais a aussi laissé passer trois erreurs sur quatre. Cette variante a été écartée. La version retenue conserve la consigne initiale et fournit au vérificateur les tests du projet explicitement sélectionnés lorsqu’ils tiennent dans son contexte. Le script `scripts/evaluate_studio_review.py` permet de répéter cette évaluation.

## Essais fonctionnels

- **Demande ambiguë.** Dans Edge, « aide moi en math » a affiché sa question de clarification après 470 ms sur le poste testé, sans génération de tokens.
- **Fenêtre de contexte.** Ministral 3B sous Vulkan a retrouvé les trois codes placés dans des textes de 1 024, 2 027 et 3 063 tokens. Le moteur a traité 1 115, 2 118 et 3 154 tokens avec le gabarit. Durée totale de la série 24,55 s.
- **Photos.** Sur un PNG rouge uniforme, Ministral 3B a d’abord répondu « bleu clair ». Avec la mesure locale des pixels, il a répondu « Rouge ». Sur une scène de table sans dominante uniforme, il a identifié un « bol ou tasse en céramique lavande ». Ces deux images couvrent des cas distincts et ne mesurent pas la précision générale du modèle.
- **Recherche Web.** Trois requêtes en ligne ont renvoyé la notice DOI attendue (Crossref, 0,83 s), la version LTS du registre Node.js (0,78 s) et la documentation Python de pathlib (0,64 s). Le lien officiel Node.js a également été ouvert dans le panneau des sources. Les temps dépendent du réseau et des fournisseurs.
- **Documents.** Export et relecture dans NOMA d’un DOCX et d’un PDF présentant un calcul d’énergie. Vérification du résultat de 9 J, des équations natives dans le DOCX et du rendu de la page PDF. La pagination dans Microsoft Word installé reste à vérifier.
- **Studio.** Dans Edge, compilation de deux fichiers TypeScript avec import relatif. Le module produit a donné 12 à l’exécution. Tests JavaScript et Python, refus en lecture seule et affichage à 1 024 pixels vérifiés. La compilation TypeScript transforme le code sans en vérifier les types.
- **Images.** Un premier rendu a échoué avec le petit décodeur. Le VAE complet vérifié a produit une photographie synthétique de tasse violette en **10,94 s** sous Vulkan, en 512 × 512 et quatre étapes. Le temps correspond au processus de rendu, après vérification des fichiers. Les poids sont facultatifs. [Décodeur utilisé](https://huggingface.co/Comfy-Org/Flux-2-Klein-4B/tree/5b3abca5c0dc1ecd4eaf3340868d09063fc1c965/split_files/vae)

## Contrôles de régression

117 tests Python, 23 tests de l’interface et 4 tests du service de distribution Web ont réussi. L’essai réel de l’API locale a vérifié la génération normale et en flux, ainsi que le refus HTTP 401 avec une clé invalide et après révocation. L’organisation d’un historique synthétique et la recherche Web du même profil ont abouti. Le passage à un modèle manuel puis le retour en automatique ont été testés. À la question de mécanique « 2 kg à 3 m/s² », NOMA a répondu 6. Une génération a été suspendue puis reprise à la demande. Un essai distinct, avec un seuil GPU temporaire de 50 °C, a enregistré 2,66 s de pause et 14,2 s de cadence réduite sur une génération complète de 51,39 s. Le calcul du couple, de la puissance et de l’énergie a abouti après la reprise.

L’installateur a été testé sous Windows 10 22H2 avec une installation neuve, la migration depuis la 0.5.0, les deux choix de conservation des données et la restauration après échec. La version portable extraite a démarré et exécuté un programme dans le Python isolé embarqué.

## Matériel restant à vérifier

Les portables Ryzen AI à mémoire partagée demandent un essai physique sur secteur puis sur batterie. Vérifier le moteur réellement sélectionné, le premier texte visible, la RAM minimale disponible et les sondes exposées par le pilote. Reprendre le même exercice de mécanique après retour au profil automatique. La puissance mesurée d’un GPU ne représente pas celle du portable entier.

CUDA, SYCL, ROCm, les capteurs de chaque fabricant, la consommation de la plateforme complète et les NPU nécessitent des machines spécifiques. L’accélération NPU est à l’étude. Aucun moteur NPU n’est livré. Le moteur d’images facultatif utilise stable-diffusion.cpp et des poids distincts. L’analyse d’images utilise un modèle de vision compatible. Ollama peut être mesuré avec son serveur local, ses poids et son contexte explicitement identifiés.
