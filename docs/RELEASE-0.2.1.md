# NOMA 0.2.1

- Formules LaTeX en ligne et en bloc, avec polices locales ; les exemples de code restent littéraux.
- Fin des plafonds arbitraires de génération normale. Poursuite automatique lors du renouvellement du contexte ; les détails anciens peuvent être perdus.
- Refroidissement par réduction de cadence ou attente avec reprise, sans échéance de pause. Les protections mémoire et l’arrêt utilisateur restent actifs.
- Diagnostics locaux par réponse : compteurs de tokens du moteur, segments, durées, RAM/VRAM disponible selon les fournisseurs, sondes horodatées, pauses et cause de fin. Export JSONL gzip ; collecte et conservation configurables.

Validation réelle sur un PC isolé : une réponse de code Python longue a été terminée par le modèle et sa syntaxe vérifiée sans exécuter le code produit. Un essai avec contexte physique limité à 2 048 tokens a traversé trois segments et s’est terminé normalement. Les mesures détaillées restent privées ; ces essais ne garantissent pas la correction des réponses ni les performances sur un portable.

La capture de l'essai reste dans le dossier local de validation et n'est pas distribuée.
