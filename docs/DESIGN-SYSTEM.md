# Règles d'interface

- Typographie : Century Gothic si installée, Segoe UI puis sans-serif en secours.
  La police n'est pas empaquetée ; sa présence dépend de la licence et des polices
  de Windows. Les blocs de code restent monospace, les formules utilisent KaTeX.
- Surfaces : pierre claire ou anthracite neutre. Forêt pour actions et repères,
  pas pour recouvrir chaque surface. Erreurs et états ne dépendent pas de la
  couleur seule. Focus visible et libellés accessibles.
- Échelle d'espacement : 4, 8, 12, 16, 24 et 32 pixels CSS. Contrôles de 36 px,
  ou 30 px en densité compacte ; coins de 8 px pour les contrôles et 14 px pour
  les surfaces fonctionnelles. Pas de zoom global pour corriger le DPI.
- Layout : fenêtre entière, hauteur minimale interne nulle, messages défilants,
  compositeur ancré. Navigation latérale de 238 px, rail de 68 px et panneau
  superposé sous 800 px. Les petites hauteurs réduisent la décoration et la
  hauteur de saisie ; le texte long défile dans son champ.
- Paramètres : catégories, recherche textuelle et défilement du contenu. Navigation
  horizontale dans les petites fenêtres. Les contrôles avancés ne sont pas simulés.
- Mouvement : transitions brèves sur interactions. Respect de
  `prefers-reduced-motion` et option locale pour les supprimer.
- Graphiques : données mesurées uniquement, trous pour valeurs absentes, unités,
  période, statistiques et sources explicites. Pas d'animation continue décorative.

Le master `public/assets/noma-mark.svg` conserve l'identité de ruban forêt.
`noma-symbol-small.svg` simplifie la silhouette à 16–32 px. Les PNG transparents
et l'ICO sont exportés directement des géométries vectorielles par
`scripts/RenderBrand.cs`, avec WPF Windows, sans agrandir une ancienne image.
