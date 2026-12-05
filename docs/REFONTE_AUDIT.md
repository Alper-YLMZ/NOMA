# Audit préalable à la refonte locale

Audit du 5 décembre 2026, sur la version 0.2.2. Le code existant est conservé.
Un point de restauration des sources et une copie de données de test ont été
créés avant modification. Aucune conversation personnelle n'est utilisée.

## Constats et causes

1. **Saisie hors écran en petite fenêtre.** Mesure réelle dans le navigateur
   embarqué : fenêtre 854 × 480 CSS, document haut de 580 px, saisie entre
   489 et 547 px. La hauteur minimale de l'application et l'accumulation du
   titre, des cinq cartes de modes et du compositeur provoquent le débordement.
   À 1280 × 720, le champ est accessible, mais la hiérarchie reste excessive.
2. **Paramètres sans architecture de navigation.** Une seule fenêtre empile les
   modèles, températures, essais, stockage et préférences. Le réglage du thème
   ouvre à nouveau toute la configuration initiale, profil compris.
3. **Photos mal orientées.** La préparation redirige vers le calibrage matériel.
   La taille affichée est approximative ; la progression existe déjà côté serveur.
4. **Rendu et suivi du chat.** Le défilement automatique s'impose à chaque fragment,
   même lorsque l'utilisateur relit un message. L'intégralité de la conversation
   est annoncée comme région dynamique. Le statut complet est relu toutes les
   deux secondes, même lorsque la fenêtre n'est pas visible.
5. **Capteurs insuffisamment décrits.** RAM/CPU sont mesurés ; les températures
   Windows dépendent de fournisseurs accessibles sans élévation. Les températures
   sont agrégées, sans série historique ni identifiants par appareil. Un horodatage
   global ne suffit pas à prouver la fraîcheur de chaque capteur.
6. **Perte de capteur après surchauffe.** Le gouverneur transforme une valeur
   absente en zéro. Une nouvelle mesure CPU peut donc effacer la pause causée par
   un GPU devenu inaccessible. La reprise doit exiger une mesure valide du
   composant à l'origine de la pause.
7. **Calibrage principalement orienté débit.** Le protocole existant conserve le
   chargement, premier token, RSS, VRAM accessible, énergie GPU échantillonnée et
   trois vérifications numériques. Ces vérifications ne mesurent pas la qualité
   générale. Le choix du moteur favorise surtout le débit. Les profils existants
   doivent rester utilisables lors de l'évolution du protocole.
8. **Continuation et intégration Windows.** La génération reprend déjà après une
   limite physique de contexte, sans plafond arbitraire par mode. Elle manque
   d'une détection explicite de répétition lors de la continuation. Le lanceur
   ouvre Edge en mode application ; son identité dans la barre des tâches ne
   découle donc pas automatiquement de l'icône du lanceur. Le setup conserve les
   données, mais l'écriture des fichiers ne bénéficie pas encore d'une transaction
   complète avec restauration.

## Périmètre inspecté

Frontend React : App, navigation, configuration initiale, paramètres, modèles,
matériel, diagnostics, Markdown/KaTeX, pièces jointes, thèmes et règles CSS.
Backend : service, API HTTP/session, stockage SQLite, moteur et contexte,
gouverneur, collecte de capteurs, politique des modèles, routage, téléchargements,
vision, comparaisons et exports. Distribution : lanceur, installateur,
désinstalleur et construction du runtime Windows vérifié.

## Preuves et limites

Les captures réelles privées sont conservées dans
`validation/refonte-audit/screenshots/` : accueil 1280 × 720, petite fenêtre,
paramètres, thème/profil et photos. Elles ont été rouvertes et examinées avant
modification. Elles ne constituent pas une validation complète d'accessibilité.
Les dimensions sont des pixels CSS, pas une mesure de changement physique de DPI
entre deux écrans. Le portable cible n'est pas disponible pour les tests
matériels ; les simulations doivent être explicitement distinguées.

## Séquencement retenu

Une première étape stable traite le layout, les paramètres, la personnalisation,
les capacités, le moniteur local et la fiabilité du gouverneur. Les étapes
suivantes étendent les protocoles de benchmark et la sélection multicritère, puis
l'hôte Windows et les fournisseurs matériels optionnels. Pas d'installation de
pilote implicite, pas de publication externe et pas de NOMA Developer dans ce
chantier.
