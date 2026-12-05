# NOMA 0.1.1

Mise à jour locale du 3 décembre 2026.

## Changements

- Personnalisation et benchmark obligatoire sur des pages entières, sans le chat en arrière-plan.
- Aperçu du thème conservé pendant les rafraîchissements ; le choix Système suit les changements du système.
- Thème sombre anthracite avec accents verts et sélections lisibles.
- Modèles calibrés et modèle actuellement chargé visibles dans les réglages, en lecture seule. Catalogue retiré de l’interface.
- Transitions discrètes des panneaux et de la barre latérale, respect de la réduction des animations.
- Chargement PNG, JPEG et WebP corrigé : aperçu autorisé par la politique de sécurité, gestion de la transparence et erreurs explicites.
- Chemins de données normalisés pour le lancement depuis un dossier relatif.

## Vérification

34 tests Python, 4 tests de thème et 4 tests du paquet web passent. Contrôle de style Python et compilation web passent.

Parcours réel testé dans une instance isolée : personnalisation, benchmark sur un PC de validation, puis entrée dans le chat. Une image PNG rouge chargée par le sélecteur de fichiers a reçu « Rouge. » du modèle visuel local. Aperçu d’un PNG transparent et rejet explicite d’un faux PNG également vérifiés. Aucune erreur de console pendant l’essai normal. Les mesures détaillées de la machine restent privées.

Le thème explicite reste stable au fil des rafraîchissements et Système correspond au thème du système testé. Les événements système et le nettoyage des écouteurs sont aussi couverts par tests. Captures dans validation/v011.

La distribution garde le runtime Python officiel vérifié et les lanceur/setup .NET lisibles. Aucun pilote, service Windows ou exclusion antivirus ajouté. Les modèles ne sont pas inclus dans le setup et sont choisis après mesure du nouvel ordinateur. Une connexion est nécessaire au premier téléchargement ; la génération reste locale.

## Limites

Le portable de l’utilisateur reste à tester sur son propre matériel. Les capteurs thermiques de ce PC ne sont pas accessibles : l’application le signale et continue avec ses autres garde-fous. Les résultats du benchmark ne prédisent pas tous les usages ni toutes les cartes graphiques.
