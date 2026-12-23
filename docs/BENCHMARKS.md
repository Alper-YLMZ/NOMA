# Protocole et résultats préliminaires

## Protocoles 0.6.0

Le calibrage complet évalue chaque modèle admissible sur les moteurs candidats dans le budget disque annoncé. Le protocole `noma-quick-v4` comporte trois questions notées et une sonde de débit. Le protocole `noma-extended-v4` comporte 25 questions notées et une sonde. Il couvre notamment mécanique, électricité, traduction contextualisée, rédaction sous contraintes, recherche dans un texte et raisonnement à plusieurs étapes. Un point de formatage ou une erreur d’unité peut changer la note stricte. La colonne numérique secondaire isole la valeur de certaines réponses courtes et ne valide pas leur unité.

Le délai du premier token visible exclut la réflexion cachée. Chaque essai terminé est enregistré. À la reprise, NOMA vérifie le poids du modèle, le moteur, le protocole, le contexte, les threads, l’alimentation et la signature matérielle. Une mesure de plus de sept jours doit être refaite. Le profil antérieur reste utilisable pendant un calibrage interrompu. La qualité par domaine, le délai de réponse, la durée totale et la marge de mémoire mesurée contribuent au classement. Les niveaux rapides utilisent d’abord les mesures en réponse directe.

Les instruments et résultats disponibles sur la machine de validation sont décrits dans le [bilan 0.6](VALIDATION-0.6.md).

## Protocole historique 0.3.2

L’essai rapide `noma-objective-v2` conserve ses quatre demandes et sa limite de 48 tokens. L’essai approfondi `noma-objective-v3` comporte 16 contrôles notés, dont six en mécanique, et une sonde de débit non notée. Les nouveaux exercices demandent notamment de convertir des unités, d’appliquer un rendement ou de combiner plusieurs relations. Le code Python est vérifié par analyse de sa syntaxe, sans exécution.

La suite approfondie laisse jusqu’à 384 tokens par exercice, dont un budget de réflexion de 256 tokens quand le modèle le prend en charge. La sonde de débit garde le même réglage court sans réflexion. Les essais désactivent la personnalisation, utilisent une température de 0 et une graine de 42. Ces réglages ne s’appliquent qu’aux essais. Les réponses et l’attendu sont consultables dans le détail d’un résultat.

Les notes des anciennes suites restent consultables. Comparez les résultats de même version, avec le même moteur et des conditions similaires. Les scores ne couvrent pas les problèmes ouverts ni la qualité générale.

Les réponses, paramètres, threads, température initiale/moyenne/maximale, échantillons de ressources et conditions d’alimentation sont conservés. Une courbe absente correspond à un capteur absent, pas à une mesure nulle. L’export reprend les résultats réels, pas des évaluations produites par le modèle lui-même.

Les essais ciblés peuvent réutiliser un résultat identique de moins de sept jours, en l’annonçant. Décochez cette option pour comparer plusieurs répétitions. Les modèles et le moteur sont choisis avant l’essai ; les fichiers manquants sont téléchargés seulement pour ces choix. Les poids sont vérifiés avant utilisation.

La sélection combine un poids de qualité de 60 points, un débit saturant sur 20, le premier token sur 12 et le chargement sur 8, moins une pénalité de pression CPU externe. Ces pondérations sont une politique heuristique, pas un score scientifique. Les ressources et l’énergie restent consultables ; une mesure d’énergie manquante n’est pas assimilée à une consommation nulle.

## Protocole historique v1

La suite `noma-mechanics-smoke-v1` charge un GGUF figé et utilise le mode Confort sans raisonnement caché, un contexte de 4096 tokens sur le PC de référence, une température de 0, une graine de 42 et au maximum 48 tokens de sortie par cas. Les paramètres et empreintes des modèles sont conservés dans le JSON.

Une courte explication en français sert de sonde de débit. Trois questions demandent une valeur numérique : `17 × 23`, `F = ma` pour 2 kg et 3 m/s², puis `E = 1/2 k x²` pour 200 N/m et 0,03 m. Le score compte les réponses numériques exactes qui respectent la consigne de format. Il ne couvre ni les problèmes ouverts, ni la justification, ni la rédaction, ni l’intelligence générale. Une erreur de format compte comme un échec du contrôle, même si une explication pourrait contenir la bonne valeur.

Le chargement est séparé du temps avant le premier token après préparation du contexte. La durée du moteur inclut préremplissage et sortie ; les statistiques de réponse indiquent aussi un temps incluant chargement et préparation. Le débit affiché est celui de la sonde de texte et ne mélange pas une réponse d’un token avec une rédaction longue.

Les ressources sont échantillonnées toutes les 500 ms : RAM résidente, mémoire système minimale disponible, charge CPU du processus et estimation de la charge CPU externe. Les compteurs WDDM donnent la mémoire GPU dédiée du processus lorsqu’ils sont accessibles. Les températures et la puissance GPU viennent de sondes plus lentes. L’énergie GPU est une intégration approximative d’un capteur de périphérique ; elle comprend les autres usages de ce GPU, ne soustrait pas l’inactivité et ne mesure ni le CPU ni le PC entier. Sur plusieurs GPU, la sonde de puissance la plus élevée n’équivaut pas à leur somme. Les valeurs indisponibles restent nulles.

## État des résultats avant la version 0.6

Les mesures du PC de validation restent locales : leur export contient des caractéristiques matérielles et n'est pas inclus dans le dépôt. Aucun résultat chiffré de qualité, de vitesse ou de consommation n'est revendiqué publiquement à ce stade. Il manque des répétitions, une mesure CPU/plateforme, des comparaisons à configuration identique avec les autres logiciels, plusieurs machines et une évaluation indépendante de la pertinence. Les règles d'admission de matériel portable ont été vérifiées par tests automatisés, mais pas encore sur tous les portables concernés.

## Reproduire et étendre

Lancez une instance avec un dossier distinct sous `validation/`, effectuez le calibrage et utilisez les réglages pour mesurer un ou deux modèles. Les fichiers absents sont annoncés avant le téléchargement. L’export JSON est consultable avant tout partage.

```powershell
python scripts/validate_adaptive.py --url http://127.0.0.1:PORT/
```

Ce script refuse une installation personnelle hors de `validation/`. Il vérifie attribution/réinitialisation, routage de mécanique, pause/reprise, limites thermiques et export. Il nécessite les modèles 9B et Ministral 3B préparés et une instance au repos. Il n’injecte pas de pression mémoire réelle ni de charge thermique artificielle.

Pour une étude comparative publiable : questions nouvelles et plus nombreuses, corrections indépendantes, quantification et limites explicites, exécutions à froid et à chaud, plusieurs répétitions et tous les résultats, y compris les échecs. Comparez les fronts qualité/latence/énergie plutôt qu’un seul débit maximal.

### Rappel en contexte long

Dans les essais comparatifs, **Contexte** mesure la restitution d’un renseignement au début, au milieu et à la fin de trois registres synthétiques. Le tokenizer du moteur construit des textes occupant environ 25 %, 50 % et 75 % de sa fenêtre. Les résultats indiquent le nombre réel de tokens de texte, hors gabarit. Ce protocole séparé conserve la comparabilité des suites rapide et approfondie.

## Partage communautaire

Aucun envoi automatique ni serveur communautaire n’est livré. Le JSON exclut discussions, profil personnel, chemins, clés et empreinte machine. Il contient les caractéristiques CPU/GPU/RAM et les résultats des prompts publics du protocole. Relisez-le avant de le publier volontairement via le modèle d’issue Benchmark. Une future base devra traiter consentement, retrait des données, normalisation et reproductibilité.

## Protocole de la candidate 0.8.0

Deux consignes quotidiennes à correction objective (heure et accord grammatical) accompagnent les exercices de raisonnement. Pour Instantané, le classement vérifie la présence d’une réponse terminée et correcte aux deux consignes et un plancher d’exactitude globale. Il départage ensuite les candidats par le temps total de ces réponses, le délai avant le premier texte visible et une fraction du coût de chargement. Si aucun candidat n’atteint le plancher, l’exactitude mesurée devient prioritaire. Les anciennes mesures restent consultables. Un changement de version de la suite invalide leur réutilisation pour un nouvel essai.

Sur Ryzen 7 5800X et RX 6700 XT, trois lancements par version, en alternant l’ordre, ont donné une médiane de 8,11 s (0.7.0) et 2,39 s (candidate avec préchargement) avant le premier texte. La même question arithmétique a été envoyée huit secondes après le démarrage, avec le même profil et les mêmes poids locaux. Les six réponses ont donné 12. Il s’agit d’une observation sur cette configuration, avec un temps d’attente permettant le préchargement.

Le calibrage rapide mesure ensuite deux problèmes de mécanique (réducteur et pompe) et une probabilité conditionnelle, sur le moteur retenu pour chaque modèle préparé. Ces essais utilisent la politique de raisonnement du modèle. Réfléchi et Approfondi exploitent ces résultats. Si aucun essai de raisonnement n’aboutit, le profil conserve les résultats du protocole direct et les échecs figurent dans le rapport. Le calibrage complet utilise la suite étendue.

Sur ce poste, Qwen3.5 2B et 4B ont réussi les deux tâches quotidiennes et quatre des cinq contrôles directs. Le 2B sous Vulkan a pris 0,102 s en médiane pour terminer ces deux tâches à chaud, le 4B 0,188 s. Les candidats de 0,8 et 1,7 milliard de paramètres ont échoué aux deux tâches. Ces résultats motivent l’essai du candidat 2B aux côtés du 4B sur les portables admissibles. La décision sur le portable dépend de ses propres essais.

Sur les trois contrôles de raisonnement en Vulkan, le 2B a réussi 1/3 et le 4B 2/3. Avec ces deux candidats, les mesures du poste ont retenu le 2B en Instantané et Confort, et le 4B en Réfléchi et Approfondi.
