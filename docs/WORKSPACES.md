# Web, Documents et Studio

## Web

Le bouton Web active la recherche pour le prochain message. Seule la question est utilisée pour interroger des fournisseurs connus. L’historique, les pièces jointes et le profil ne sont pas inclus dans la recherche. Les résultats retenus affichent leur URL et l’extrait reçu. Une recherche peut échouer ou donner une couverture insuffisante. Les réponses se fondent sur les extraits retenus et l’inférence s’effectue localement.

## Documents

Un brouillon peut être rédigé dans la vue Documents ou repris depuis une réponse du chat. L’export Word crée un DOCX éditable. Le PDF utilise un format A4 et une numérotation des pages. Les titres, listes, tableaux, liens HTTP et blocs de code sont exportés avec leur structure. L’export écrit le texte et ne reprend pas les images ni la mise en page d’un document importé.

La lecture locale d’un PDF ou DOCX est accessible depuis Documents et depuis le trombone dans le chat. Seul un extrait est transmis au modèle local. Le lecteur ne fait pas d’OCR et ne reproduit pas les colonnes complexes ni les annotations. Un PDF verrouillé doit être ouvert au préalable avec un outil autorisé.

## Studio

Créez un projet ou importez des fichiers UTF-8 ou un dossier. Le Studio conserve les chemins relatifs dans sa copie et écarte notamment les caches, les répertoires de dépendances et les fichiers cachés. Le filtre de fichiers porte sur les chemins. Dans l’éditeur, Ctrl+S enregistre le fichier courant.

Cochez les fichiers que le modèle peut lire et décrivez la tâche. **Analyser** produit un plan consultable dans Revue. Vous pouvez joindre ce plan à une demande de modification. **Modifier** propose des changements et affiche un diff par fichier. Appliquez seulement les fichiers choisis. Les changements restants restent en revue jusqu’à la prochaine opération sur les fichiers. L’Historique conserve jusqu’à 12 révisions par projet, et une restauration préserve la version qu’elle remplace. L’export ZIP contient la copie de travail active.

Le Studio dispose de ses propres discussions, regroupées par projet. Rouvrez une discussion pour retrouver ses demandes et résultats ou poursuivre la tâche. La requête suivante voit un résumé borné des deux derniers échanges et les fichiers cochés à cet instant. L’historique du chat principal reste distinct.

Les fichiers et les propositions sont stockés dans une base locale distincte. Un chemin est une clé du projet dans la base. Il ne donne aucun accès au disque en dehors du studio. Le modèle ne reçoit que les fichiers cochés. Python et JSON ont un contrôle de syntaxe. Le Studio ne dispose pas de terminal, de réseau, d’installation de paquets ni d’exécution du code proposé. Le ZIP contient du code texte et son exécution reste une action distincte.

### Extensions Studio

L’onglet Extensions contient trois procédures intégrées. Pour ajouter une procédure, collez son manifeste JSON dans le formulaire, relisez ses consignes et sélectionnez-la depuis le projet. L’ajout et la sélection n’envoient aucun fichier au modèle. Seule la demande explicite utilise la procédure et les fichiers cochés. Ce premier format contient six champs obligatoires et se conserve localement.

```json
{
  "schema_version": 1,
  "id": "revue-lisibilite",
  "name": "Revue de lisibilité",
  "description": "Repérer les noms ambigus et les étapes difficiles à suivre.",
  "mode": "plan",
  "instructions": "Cite les fichiers et propose trois améliorations concrètes au maximum."
}
```

`mode` vaut `plan` pour une analyse ou `edit` pour préparer des modifications. Un manifeste ne charge aucun code, outil réseau ni exécutable. Les champs inconnus sont refusés.
