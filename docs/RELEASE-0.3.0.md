# NOMA 0.3.0 — première étape de la refonte, distribution locale

Cette version est une étape utilisable de la refonte, pas l'achèvement de toutes
les ambitions du cahier des charges. Aucune publication GitHub de cette version
n'est autorisée implicitement. L'installation personnelle n'est pas remplacée
pendant les tests.

## Expérience livrée

- Chat organisé autour du viewport : messages défilants, saisie ancrée, modes
  compacts, petits écrans et barre latérale repliable. Le suivi automatique ne
  s'impose plus pendant la relecture. Les anciennes réponses se chargent par
  groupes dans les conversations longues.
- Navigation des paramètres avec recherche : apparence indépendante du profil,
  modèles, ressources, performances, essais, capacités, confidentialité et API.
- Century Gothic pour l'interface et le setup. Police de secours si elle est
  absente ; aucune police propriétaire n'est redistribuée. Code et mathématiques
  conservent leurs polices spécialisées. Navigation des dossiers en lignes avec
  un repère fin et des compteurs, plutôt que de gros boutons pleins.
- Profil facultatif enrichi, consultable, désactivable et effaçable. Une sauvegarde
  d'apparence ne remplace ni le profil ni les autres préférences.
- Modification d'un message et régénération dans une nouvelle discussion pour
  conserver l'original. Bouton de continuation pour une réponse incomplète.
- Préparation des photos dédiée, volumes calculés depuis les manifestes, espace
  disponible, progression, reprise après erreur et retrait du seul complément
  visuel. Les modèles texte partagés sont conservés.
- Master SVG du symbole, variante optique compacte, PNG transparents jusqu'à
  4096 px et ICO contenant neuf résolutions de 16 à 256 px. Les exécutables sont
  construits avec cette même ressource.

## Mesures et décisions

Le moniteur conserve une heure de mesures en mémoire, avec courbes sélectionnables,
inspection clavier/souris, minimum, moyenne, maximum et heure du pic. Les
statistiques utilisent toutes les mesures disponibles, même lorsque la courbe
est réduite pour limiter le transport. Une interruption de capteur crée un trou,
pas une température nulle. CPU par processeur logique, RAM du service et du moteur,
batterie et capteurs accessibles sont distingués. Le coût de la fenêtre Edge n'est
pas inclus dans la RAM du service.

La lecture native AMD utilise un processus persistant isolé, sans élévation ni
réglage du matériel. Une requête bloquée est bornée, puis le fournisseur est arrêté
et réessayé avec temporisation. Les températures disponibles par adaptateur ont
leur identité et leur horodatage. Les sorties vidéo AMD sont regroupées par adresse PCI lorsque disponible ;
l’index ADL reste une solution de secours limitée à la session. NVIDIA utilise ses identifiants GPU lorsque
son outil est disponible. La régulation conserve séparément la pause des capteurs
qui ont réellement dépassé un seuil ; la disparition d'un GPU chaud n'est pas
effacée par la lecture d'un autre GPU froid.

Le laboratoire propose un protocole rapide et un protocole approfondi avec scores
objectifs par catégorie, réponses consultables, courbes enregistrées et export.
Le code généré est vérifié statiquement, jamais exécuté. Les essais ciblent un ou
deux modèles et un moteur. Le cache réutilise uniquement les essais récents dont
la machine, les empreintes, le runtime, le contexte, les threads, l'alimentation,
la profondeur et le protocole correspondent ; les dates ne sont pas falsifiées.

La politique de choix du moteur combine contrôles réussis, débit, premier token,
chargement et pression CPU externe. Ces pondérations sont une politique explicite,
pas une nouvelle mesure d'intelligence. En mode Automatique, les résultats
approfondis par catégorie peuvent départager les modèles installés, en tenant
compte du modèle déjà chargé. Les choix manuels par niveau restent prioritaires.
Une expression arithmétique seule peut être résolue exactement par un calculateur
rationnel local, sans appel de modèle ni exécution de code.

Les continuations détectent aussi un bloc de code resté ouvert et les répétitions
de segments identiques. Il n'y a pas de plafond arbitraire de sortie normale.
La fenêtre de contexte et les garde-fous mémoire restent réels : ce mécanisme ne
crée pas une mémoire illimitée et ne garantit pas la complétude sémantique.

## Windows et conservation des données

Le setup prépare les fichiers avant remplacement. Une erreur de copie ou
d'enregistrement tente de restaurer les fichiers et l'inscription Windows
précédents. Une restauration elle-même empêchée conserve son dossier de secours
et affiche son emplacement. Les conversations, poids et réglages ne font jamais
partie des fichiers remplacés. Les raccourcis sont créés après le remplacement ;
une défaillance de cette étape ne rend pas les données invalides et peut nécessiter
de relancer le setup.

Les exécutables ne sont pas signés Authenticode. Aucun pilote, service système,
exception antivirus ni modification de protection n'est installé.

## Limites de cette étape

- L'hôte reste Edge en mode application. Une vraie migration WebView2 et la
  maîtrise complète de l'identité de la fenêtre dans la barre des tâches restent
  à valider séparément. Le manifeste DPI des exécutables n'est pas une preuve
  de validation physique entre deux écrans de DPI différents.
- LibreHardwareMonitorLib/PawnIO ont fait l'objet d'une étude, pas d'une intégration
  livrée. Les températures CPU/CCD, fréquences, ventilateurs, puissance plateforme
  et certains iGPU restent indisponibles lorsque les API accessibles ne les donnent
  pas. Aucun zéro ne les remplace. Voir l'étude de télémétrie.
- Les exercices sont peu nombreux et principalement à format strict. Le test de
  rappel n'évalue pas un contexte géant ; les modes de raisonnement ne sont pas
  comparés scientifiquement entre eux. Réfléchi et Approfondi ont encore les mêmes
  paramètres internes sur le moteur actuel.
- Import de GGUF arbitraires, contextes personnalisés, collecte communautaire,
  NPU et portages ne sont pas livrés. NOMA Developer reste uniquement documenté.
- Le portable cible n'est pas physiquement disponible pour cette validation.

Les résultats réellement obtenus et les captures de cette étape sont distingués
des simulations dans le rapport de validation.
