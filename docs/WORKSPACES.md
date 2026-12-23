# Web, Documents et Studio

## Discussion et niveaux de réflexion

Dans la zone de saisie, **Automatique** tient compte de la demande et du calibrage. Pour choisir vous-même, ouvrez le sélecteur. Utilisez les flèches pour naviguer, Entrée pour valider et Échap pour fermer sans modifier la sélection. Le brouillon reste en place. Les réglages permettent de consulter les modèles associés aux niveaux et de revenir aux recommandations.

<img src="images/noma-reasoning-0.8.3.png" width="370" alt="Automatique, Instantané, Confort, Réfléchi et Approfondi, avec Réfléchi sélectionné">

## Web

Le bouton Web active la recherche pour le prochain message. Seule la question est utilisée pour interroger des fournisseurs connus. L’historique, les pièces jointes et le profil ne sont pas inclus dans la recherche. Les résultats retenus affichent leur URL et l’extrait reçu. Une recherche peut échouer ou donner une couverture insuffisante. Les réponses se fondent sur les extraits retenus et l’inférence s’effectue localement.

Une question citant un DOI interroge le registre Crossref avec ce seul identifiant. Le résultat fournit des métadonnées bibliographiques, dont les auteurs et la date lorsqu’ils sont disponibles. La consultation du texte intégral dépend de l’éditeur.

## Documents

Ouvrez **Rédaction** pour créer un brouillon ou retravailler une réponse du chat. La barre d’outils permet de choisir une police, une taille et un alignement pour le document, et d’appliquer des styles au passage sélectionné. L’aperçu à côté du brouillon montre la mise en forme.

Sélectionnez un passage, puis choisissez **Proposer une réécriture**. Une consigne facultative guide le modèle local. Comparez les deux versions et appliquez la proposition si elle vous convient. Vous pouvez aussi partir d’un brouillon vide en donnant une consigne. Pour conserver le résultat et la mise en forme sur cet appareil, utilisez **Enregistrer le brouillon**.

L’export Word crée un DOCX éditable. Le PDF utilise un format A4 et une numérotation des pages. Les titres, listes, tableaux, liens HTTP et blocs de code sont exportés avec leur structure. Les polices standard du PDF peuvent utiliser Roboto pour les caractères hors du jeu de base. L’export écrit le texte et conserve la mise en forme du brouillon. La lecture d’un fichier importé extrait son texte.

La lecture locale d’un PDF ou DOCX est accessible depuis Documents et depuis le trombone dans le chat. Seul un extrait est transmis au modèle local. Les fractions, racines, puissances et indices usuels sont convertis en équations Word éditables. Dans le PDF, ces expressions sont transcrites en notation linéaire sélectionnable. Les expressions mathématiques non prises en charge conservent leur source. Le lecteur ne fait pas d’OCR et ne reproduit pas les colonnes complexes ni les annotations. Un PDF verrouillé doit être ouvert au préalable avec un outil autorisé.

## Studio

Cliquez sur le logo, choisissez **NOMA Studio** et décrivez votre idée dans **Nouvelle discussion**. Une copie de travail locale est créée au premier envoi. Vous pouvez ensuite la nommer, y retrouver la discussion ou importer des fichiers UTF-8 et des dossiers dans un projet. Le Studio conserve les chemins relatifs dans sa copie et écarte notamment les caches, les répertoires de dépendances et les fichiers cachés. Pour un dépôt qui dépasse la capacité de la copie de travail (160 fichiers, 2 Mo de texte), filtrez les chemins à importer. Le choix se fait avant lecture du contenu. Le filtre de fichiers dans l’atelier porte aussi sur les chemins. Dans l’éditeur, Ctrl+S enregistre le fichier courant.

Cochez les fichiers que le modèle peut lire et décrivez la tâche. Si les sources sélectionnées dépassent le budget de contexte, Studio recherche des extraits liés aux termes de la demande. Pour un extrait, le modèle doit proposer un remplacement dont le texte d’origine est unique dans le fichier. Le reste du fichier est conservé dans la révision. **Analyser** produit un plan consultable dans Revue. Vous pouvez joindre ce plan à une demande de modification. **Modifier** propose des changements et affiche un diff par fichier. Appliquez seulement les fichiers choisis. Les changements restants restent en revue jusqu’à la prochaine opération sur les fichiers. L’Historique conserve jusqu’à 12 révisions par projet, et une restauration préserve la version qu’elle remplace. L’export ZIP contient la copie de travail active.

Le Studio dispose de ses propres discussions, regroupées par projet. Rouvrez une discussion pour retrouver ses demandes et résultats ou poursuivre la tâche. La requête suivante voit un résumé borné des deux derniers échanges et les fichiers cochés à cet instant. L’historique du chat principal reste distinct.

Les fichiers et les propositions sont stockés dans une base locale distincte. Un chemin est une clé du projet dans la base. Il ne donne aucun accès au disque en dehors du studio. Le modèle reçoit les sources cochées et un aperçu structurel borné du projet. Python et JSON ont un contrôle de syntaxe.

### Créer et lancer un jeu 2D

Ouvrez une discussion dans Studio, puis choisissez **Créer un jeu sur grille** pour partir d’une idée. Cette action ajoute des fichiers et protège les noms existants. Pour améliorer ensuite un fichier, sélectionnez-le dans **Atelier**, puis choisissez **Modifier**.

Pour un Snake ou un autre jeu sur grille, choisissez **Créer un jeu 2D**, relisez la proposition et appliquez le fichier `.game.js`. Ouvrez **Jeu 2D → Jouer**. Le clavier et les boutons de l’interface transmettent uniquement cinq commandes. Le jeu tourne dans QuickJS isolé. Le navigateur dessine les cellules reçues. L’accès étendu conserve la relecture indépendante, et la lecture seule bloque le lancement.

Un fichier `.game.js` définit `globalThis.studioGame = (keys) => ({ cells, score, message })`. Chaque cellule est un triplet `[x, y, couleur]`. Les coordonnées vont de 0 à 23 et la couleur de 0 à 5. Le moteur appelle la fonction à intervalle régulier avec un tableau de touches parmi `up`, `down`, `left`, `right` et `start`. Conservez l’état entre les appels. L’aperçu HTML de l’Atelier reste statique. Les jeux qui dépendent du DOM ou d’une bibliothèque externe peuvent être exportés vers un autre environnement.

**Importer une carte Graphify** lit un `graph.json` choisi dans le navigateur. Les chemins doivent correspondre à ceux de la copie Studio. Les symboles et relations entre ces fichiers forment une carte Markdown consultable. Cochez-la pour la transmettre au modèle avec une demande. Le fichier Graphify d’origine reste sur le disque.

### Terminal et autorisations

Dans **Terminal**, utilisez `map` pour voir les symboles et imports, `cat fichier` pour lire une source, `git diff` et `git log` pour examiner les révisions. Le bouton Git exporte l’historique conservé. Pour en faire un dépôt, exécutez `git clone projet.bundle mon-projet` avec Git sur votre machine.

| Permission du projet | Opérations disponibles |
| --- | --- |
| Lecture seule | Inspection des fichiers et de la structure. Les écritures et les exécutions sont bloquées. |
| Manuelle | L’utilisateur lance les commandes et applique les changements depuis la revue. |
| Espace de travail | Le cycle de développement peut proposer, tester et appliquer un changement dans la copie du projet. |
| Étendue | Le cycle exige aussi une relecture favorable par un autre modèle préparé avant de tester et d’appliquer la proposition. |

La révision du projet change lors d’une révocation. Les propositions antérieures sont alors invalidées. Pour le développement automatique, ajoutez des tests de référence au projet. En cas d’échec, la boucle transmet la sortie au modèle et tente une correction. La demande, les fichiers choisis, le numéro de tentative et la proposition sont sauvegardés. Après fermeture, rouvrez la discussion et sélectionnez **Reprendre la tâche**. Après trois tentatives, elle rend la main. Le passage des tests couvre uniquement ce qu’ils vérifient.

- **JavaScript** utilise QuickJS dans un Web Worker. `run fichier.js` exécute un module local et `test` lance les fichiers `.test.js`, `.spec.js` et leurs équivalents MJS. Les sorties de console et les assertions sont disponibles.
- **Compilation**. `build src/main.ts` résout les imports relatifs de la copie de travail et produit un module `.mjs` téléchargeable, avec esbuild et WebAssembly. Le compilateur transforme JS, JSX, TS et TSX. La vérification statique des types TypeScript nécessite un outil distinct.
- **Python** utilise CPython dans Wasmtime. `python fichier.py` lance un script, `compile fichier.py` vérifie sa compilation et `test-python` découvre les tests unittest. Le projet et la bibliothèque standard sont montés en lecture seule. La durée maximale d’une commande Python est de 45 secondes.
- **Dépendances** accepte sur confirmation une petite roue Python pure locale `py3-none-any`. Studio contrôle le contenu des sources et les empreintes RECORD. L’origine de la roue reste à vérifier par la personne qui la fournit.
- **Aperçu HTML** affiche le document statique dans un cadre isolé. Pour les chaînes natives, le réseau ou les applications demandant un terminal système, exportez le projet et utilisez vos outils locaux.

En autorisation étendue, une commande de test, de compilation ou d’exécution passe aussi devant le vérificateur indépendant. Le journal conserve sa décision et la fin de la sortie. Une modification de la révision entre deux étapes invalide l’approbation.

## Images locales

Après le calibrage, l’espace Images propose de préparer FLUX.2 klein 4B sur les machines disposant d’au moins 16 Gio de RAM. Le premier téléchargement facultatif représente environ 5,3 Go. Un rendu demande 9 Gio de RAM disponibles au démarrage. La galerie conserve localement les PNG de 512 × 512 pixels. Le moteur utilise quatre étapes de diffusion. La préparation des poids demande Internet. Le rendu utilise le PC.

## Extensions Studio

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

### Sites et applications Flask

Après avoir appliqué les fichiers, ouvrez **Terminal**, sélectionnez le point d’entrée et cliquez sur **Lancer le serveur**. **Ouvrir dans le navigateur** affiche l’application et **Arrêter le serveur** libère son port. Chaque lancement utilise la révision confirmée. Après une modification, arrêtez et relancez le serveur pour tester les nouveaux fichiers.

Pour un site statique, utilisez des liens relatifs entre vos fichiers HTML, CSS et JavaScript. Pour Flask, exposez une instance de Flask au niveau du module choisi. L’installation facultative du pack s’effectue depuis le terminal. Son volume est indiqué avant le téléchargement. Le relais HTTP écoute sur la boucle locale et appelle les routes WSGI dans un environnement Python WebAssembly. Le code du projet ne peut lancer ni le serveur Werkzeug ni un processus Windows. Les bibliothèques natives, extensions téléchargées par pip, WebSockets et serveurs Node arbitraires restent hors de ce périmètre.

La lecture seule interdit le lancement. L’accès étendu exige une revue indépendante avant exécution. Le journal garde le résultat des opérations. Révoquer les permissions arrête le serveur. Une seule prévisualisation peut fonctionner sur le poste à un instant donné.
