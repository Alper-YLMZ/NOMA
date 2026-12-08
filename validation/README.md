# Validation locale

Les fichiers de cette section décrivent les vérifications réellement effectuées. Les captures, sorties JSON et journaux de test sont exclus de Git pour éviter de publier par inadvertance des informations propres à l’ordinateur.

- `calibration-desktop.json` : profil et mesures issus de l’API réelle.
- `chat-*.json` : questions et réponses du moteur local, avec les statistiques renvoyées.
- `desktop-*.png`, `mobile-*.png`, `comparison-*.jpg` : captures de l’interface construite et comparaisons avec la maquette.

Les tests automatisés de sélection utilisent des configurations simulées. Ils vérifient les règles ; ils ne prouvent pas les performances sur un portable réel.
