# Feuille de route

## Avant une première release communautaire large

- Valider les installations, mises à jour et désinstallations sur Windows 10 et 11, avec des comptes standards et plusieurs pilotes GPU.
- Tester de vrais portables à RAM partagée, notamment des configurations de 8, 16 et 24 Go.
- Répéter les comparaisons à froid et à chaud et ajouter des problèmes de mécanique, rédaction, code et synthèse corrigés indépendamment.
- Vérifier CUDA sur NVIDIA ; valider les dépendances ROCm et SYCL sur les appareils réellement pris en charge.
- Signer les distributions, faire relire les surfaces réseau et la chaîne de téléchargement, conserver les protections antivirus.

## Étapes suivantes

- Affiner la politique selon la qualité observée par domaine, la latence souhaitée et le coût de changement de modèle, plutôt qu’une taille de fichier supposée intelligente.
- Mesurer l’énergie CPU/plateforme lorsque des compteurs fiables existent ; séparer consommation totale, différentielle et GPU.
- Portage Linux puis Apple Silicon (Metal/MLX), avec adaptateurs et tests dédiés.
- NPU : détecter les matériels réellement exploitables, disposer de modèles convertis/licenciés, intégrer ONNX Runtime GenAI ou un backend approprié. Aucune équivalence automatique GGUF/NPU.
- Export/import normalisé de benchmarks ; revue des données avant envoi volontaire, consentement distinct et révocable. Base communautaire sans compte obligatoire pour l’usage local et sans télémétrie implicite.
- Environnement de développement local et outils système à permissions explicites.

Les éléments futurs ne sont pas présentés comme des fonctions livrées. Le dépôt reste local tant que sa publication n’a pas été demandée explicitement.

## NOMA Developer — conception future uniquement

Un espace de travail choisi par l’utilisateur, explorateur, éditeur, compréhension de projet, propositions de modifications avec diff, terminal isolé, tests, Git et prévisualisation sont envisagés. Aucun de ces outils n’est activé dans la 0.3.0. Leur mise en œuvre devra imposer un périmètre de fichiers, des permissions explicites, des approbations pour les actions sensibles, l’isolation des processus et une restauration des modifications.

## Étapes restantes de la refonte 0.3

- Fournisseur LibreHardwareMonitorLib persistant isolé ; éventuel PawnIO officiel signé avec consentement séparé, sans élévation de toute l’application.
- Hôte WebView2 et identité native de fenêtre, validation de changements physiques de DPI entre écrans.
- Validation sur le portable de référence et sur plusieurs GPU/iGPU réels ; identification du périphérique effectivement choisi par le runtime.
- Protocoles plus riches, répétitions à froid/chaud, raisonnement activé/désactivé, contexte long, énergie plateforme et comparaisons indépendantes.
- Réduction de la dette CSS héritée après stabilisation des nouveaux parcours ; import de modèles et capacités documentaires supplémentaires après validation.
