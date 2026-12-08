# NOMA 0.3.1 — état de la version expérimentale

Cette mise à jour apporte quinze choix de thèmes, un logo adaptable, des titres
de discussions proposés par le modèle après trois messages, des propositions de
classement révisables et une meilleure détection des GPU sous Windows via DXGI.
Les titres et dossiers choisis manuellement sont conservés.

Le setup reste destiné à Windows 10/11 x64. Le premier calibrage requiert une
connexion pour télécharger le moteur et le seul modèle sélectionné. Les poids
des modèles ne sont pas inclus dans le setup. L'inférence fonctionne ensuite
localement ; la recherche Web reste une option explicitement activée.

## Vérifications et limites

- La sélection du GPU et la conservation de l'empreinte de calibrage ont été
  vérifiées sur un PC fixe de validation. Cela ne démontre pas
  la compatibilité des autres GPU, notamment les iGPU et configurations mixtes.
- Les palettes, titres, classement et chemins backend ont des tests locaux. La
  génération réelle d'un titre a été observée sur la machine de validation.
- LibreHardwareMonitor et PawnIO ne sont pas intégrés. L'audit et la décision
  sont consignés dans [le rapport matériel](LHM-PAWNIO-AUDIT-2026-12-05.md).
  Une température CPU indisponible ne doit jamais être inventée.
- Le lanceur Windows ouvre toujours l'interface dans un conteneur navigateur ;
  l'identité de son bouton de barre des tâches doit encore être validée sur
  une installation propre.
- Les binaires NOMA ne sont pas signés Authenticode. Les alertes de réputation
  peuvent donc varier ; aucune exclusion antivirus n'est demandée.
- Les comparaisons de qualité, vitesse, autonomie et consommation nécessitent
  encore des répétitions sur plusieurs ordinateurs, notamment portables.

La [version 0.3.0](RELEASE-0.3.0.md) documente les fonctions déjà présentes
et les limites de la première étape.
