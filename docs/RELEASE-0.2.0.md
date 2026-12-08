# NOMA 0.2.0

Version expérimentale préparée localement le 4 décembre 2026.

- Modèles alternatifs compatibles, attribution par niveau après essai, réinitialisation des recommandations.
- Règles adaptées aux portables de 24 Go à mémoire partagée ; mécanique et physique incluses dans le routage de réflexion.
- Historique de mesures, comparaison de deux modèles et export volontaire sans conversations.
- Température AMD via pilote existant, températures NVIDIA/fournisseurs WMI si accessibles ; VRAM du processus via compteurs Windows.
- Seuils thermiques réglables à la baisse, budgets réduits sur batterie/chaleur, pause/reprise et arrêt mémoire critique.
- CUDA épinglé avec dépendances officielles et repli ; ROCm/SYCL expérimentaux. NPU/macOS non intégrés.
- README, fiche GitHub, sécurité, protocole, résultats préliminaires, modèles d’issues et workflow de vérifications préparés. Aucune publication effectuée.

Les tests réels ont vérifié choix et retour automatique, question de mécanique, pause/reprise manuelle et thermique, comparaison et export dans une instance isolée. Les résultats ne démontrent pas de supériorité générale de qualité, temps ou énergie. Le portable de l’utilisateur reste à valider physiquement. La consommation totale du PC n’est pas mesurée.

Après une mise à jour depuis 0.1, le profil précédent reste utilisable hors ligne et une invitation à refaire le calibrage apparaît. Relancez-le sur le portable pour appliquer les nouvelles règles de choix ; aucune réinstallation de modèle ne se déclenche simplement en ouvrant l’application.
