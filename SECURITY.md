# Sécurité

La préversion Windows fonctionne sous le compte de l’utilisateur. Un compte Windows de confiance est supposé : un programme malveillant déjà exécuté sous le même compte peut lire ou modifier ses fichiers. SQLite et les clés locales ne sont pas chiffrés au repos.

L’application et le moteur utilisent des ports loopback séparés. Les requêtes de l’interface sont protégées par une session, un en-tête spécifique et les contrôles Host/Origin. L’API LAN est distincte, facultative et protégée par clé ; elle utilise HTTP et doit rester sur un réseau de confiance. N’exposez pas son port sur Internet.

Les modèles et moteurs viennent de manifestes figés avec SHA-256. NOMA n’installe pas de pilote, ne désactive pas Defender et ne crée pas d’exclusion antivirus. La sonde AMD n’utilise que des API de lecture du pilote présent, dans un processus isolé avec délai maximal. Les sondes défaillantes ne doivent pas empêcher l’usage de l’application.

La pause conserve la mémoire. Une pression mémoire critique arrête la génération ; les limites de température applicatives sont complémentaires des protections matérielles du constructeur. Les modèles peuvent produire des réponses incorrectes ou des instructions risquées : Studio peut exécuter des tests dans QuickJS ou CPython/WASI après attribution des droits du projet. Les processus invités disposent de limites de mémoire, de durée et de sortie. L’hôte conserve la décision d’appliquer une proposition. Un second modèle peut se tromper. [Autorisations et périmètre](docs/WORKSPACES.md)

## Traitement des images dans la 0.8.3

L’[avis de sécurité de Pillow](https://github.com/advisories/GHSA-rr9w-vmjp-9cg9) décrit un défaut des opérations de division et de modulo de `ImageMath`. NOMA n’utilise pas ce module. À la date des essais, aucune version corrigée n’était disponible.

- Le paquet Windows exclut `PIL.ImageMath` et son extension native du fichier de distribution vérifié. Une mise à jour retire les copies appartenant à l’installation précédente. Les contrôles portent sur le ZIP et les modules réellement accessibles après installation.
- La lecture des pièces jointes autorise uniquement les décodeurs JPEG, PNG et WebP. Les rendus générés doivent être des PNG.
- L’environnement de développement standard installe la distribution complète de Pillow 13.0.0. L’avis s’applique toujours à cette distribution. N’utilisez pas les fonctions concernées. L’audit conserve le signalement. Il vérifie le contenu produit et bloque toute autre alerte, une analyse incomplète ou l’annonce d’un correctif pour cette version. Mettre à jour la dépendance et son empreinte dès la disponibilité d’un correctif, puis retirer le traitement de cet avis de l’audit.

## Signaler un problème

Ne joignez pas de discussions privées, de clé API, de chemin personnel ou de journal non relu à une issue publique. Après publication du dépôt, utilisez le signalement privé GitHub si les mainteneurs l’activent. Sans canal privé disponible, demandez un moyen de contact en décrivant la catégorie du problème sans publier les détails exploitables ou sensibles.

Les essais de provenance précédents sont documentés dans [le rapport du 3 décembre](docs/SECURITY-AUDIT-2026-12-03.md). Ils ne remplacent pas un audit indépendant et ne permettent pas de conclure à l’innocuité absolue d’un exécutable ou d’un modèle.
