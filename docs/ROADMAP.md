# Feuille de route

## Préversion 0.8.3

La nouvelle fenêtre Windows, la sélection du niveau de réflexion, les conversations Studio et le parcours de mise à jour font partie de la préversion. Les prochaines validations prioritaires concernent les écrans de portables, les GPU intégrés et les projets Web générés avec des modèles légers. [Essais et limites](VALIDATION-0.8.3.md)

## Mesures de référence de la version 0.6

Le travail sur le terminal, les autorisations, les profils d’effort et le calibrage complet est accessible dans la préversion Windows 0.6.0. Les prochains essais portent sur les GPU intégrés, la batterie et d’autres pilotes. Le rendu d’image a été mesuré sur un GPU AMD dédié. La validation sur d’autres GPU, l’exécution native de chaînes de compilation supplémentaires et les NPU demandent des essais distincts. [Mesures et couverture](VALIDATION-0.6.md)

## Avant une première release communautaire large

- Valider les installations, mises à jour et désinstallations sur Windows 10 et 11, avec des comptes standards et plusieurs pilotes GPU.
- Tester de vrais portables à RAM partagée, notamment des configurations de 8, 16 et 24 Go.
- Répéter les comparaisons à froid et à chaud et ajouter des problèmes de mécanique, rédaction, code et synthèse corrigés indépendamment.
- Vérifier CUDA sur NVIDIA et valider les dépendances ROCm et SYCL sur les appareils réellement pris en charge.
- Signer les distributions, faire relire les surfaces réseau et la chaîne de téléchargement, conserver les protections antivirus.

## Étapes suivantes

- Affiner la politique selon la qualité observée par domaine, la latence souhaitée et le coût de changement de modèle, plutôt qu’une taille de fichier supposée intelligente.
- Mesurer l’énergie CPU/plateforme lorsque des compteurs fiables existent ; séparer consommation totale, différentielle et GPU.
- Portage Linux puis Apple Silicon (Metal/MLX), avec adaptateurs et tests dédiés.
- NPU : détecter les matériels réellement exploitables, disposer de modèles convertis/licenciés, intégrer ONNX Runtime GenAI ou un backend approprié. Aucune équivalence automatique GGUF/NPU.
- Export/import normalisé de benchmarks ; revue des données avant envoi volontaire, consentement distinct et révocable. Base communautaire sans compte obligatoire pour l’usage local et sans télémétrie implicite.
- Élargir les chaînes de compilation isolées de Studio et mesurer sur des projets de plus grande taille les faux refus du vérificateur.

Le guide de Studio décrit les actions disponibles et leurs permissions dans la préversion. [Fonctionnement des espaces de travail](WORKSPACES.md)

## Chantiers complémentaires

- Fournisseur LibreHardwareMonitorLib persistant isolé ; éventuel PawnIO officiel signé avec consentement séparé, sans élévation de toute l’application.
- Hôte WebView2 intégré dans la candidate 0.8.0. Valider le déplacement de sa fenêtre entre deux écrans physiques de DPI différents et les installations sans Evergreen.
- Validation sur le portable de référence et sur plusieurs GPU/iGPU réels ; identification du périphérique effectivement choisi par le runtime.
- Protocoles plus riches, répétitions à froid/chaud, raisonnement activé/désactivé, contexte long, énergie plateforme et comparaisons indépendantes.
- Réduction de la dette CSS héritée après stabilisation des nouveaux parcours ; import de modèles et capacités documentaires supplémentaires après validation.
