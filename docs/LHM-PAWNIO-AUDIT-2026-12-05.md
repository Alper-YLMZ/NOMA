# Audit local LibreHardwareMonitor et PawnIO — 5 décembre 2026

## Décision

LibreHardwareMonitor (LHM) et PawnIO ont été téléchargés dans un répertoire
privé de vérification, mais **ni installés ni intégrés à NOMA**. Aucun service,
pilote ou permission administrateur n'a été ajouté. Le bénéfice mesuré sans
pilote est faible sur le PC de validation : le GPU expose déjà ses températures
par le fournisseur AMD existant et la température CPU renvoyée par LHM est
invalide. L'installateur PawnIO signé ne suffit pas à lever le risque d'un
pilote noyau offrant des accès matériels étendus ; son dépôt d'installation
public ne contient pas le code de l'installateur permettant d'auditer ce binaire.

Le scan Defender sans détection ne prouve pas l'absence de vulnérabilité.

## Sources et artefacts vérifiés

| Composant | Version et provenance | Vérification locale |
| --- | --- | --- |
| LHM | [v0.9.6 officielle](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor/releases/tag/v0.9.6), source au commit `3d331e3370efb858411f19511373eff65a218701` | ZIP SHA-256 `086d9f1b5a99e643edc2cfaaac16051685b551e4c5ac0b32a57c58c0e529c001`, identique au digest publié par GitHub ; Defender : aucune détection sur la source, le ZIP et l'extraction ; EXE et DLL LHM non signés |
| PawnIO | [v2.2.0 officielle](https://github.com/namazso/PawnIO.Setup/releases/tag/2.2.0) ; [source du pilote](https://github.com/namazso/PawnIO) au commit `9d52965895588b0ffa3703b72eec75ba19f4ccc0` | EXE SHA-256 `1f519a22e47187f70a1379a48ca604981c4fcf694f4e65b734aaa74a9fba3032`, identique au digest GitHub ; signature Authenticode valide au nom de `namazso.eu` ; Defender : aucune détection |

Les fichiers téléchargés sont conservés hors des sources et exclus des archives
publiques. Les services Windows `PawnIO` et `WinRing0_1_2_0` étaient absents
(`sc.exe` 1060). L'état global de Defender et l'inventaire CIM des pilotes ne
pouvaient pas être lus dans cette session (accès refusé). Les scans ciblés ont
été effectués avec l'outil Defender installé. Aucune protection Windows n'a été
désactivée. Aucun installateur LHM ou PawnIO n'a été exécuté.

## Code, privilèges et données

LHM permet d'activer seulement les familles de capteurs demandées dans
`Computer.Open`. Son code comprend des chemins de contrôle de ventilateurs :
ils ne sont pas utilisés par le simple lecteur avec réglages par défaut. Le
mode réseau doit rester désactivé pour une éventuelle intégration locale.
PawnIO expose des opérations matérielles privilégiées depuis un pilote noyau.
Les capteurs CPU et carte mère peuvent demander une élévation ou ce pilote.
Une future intégration devrait isoler le collecteur, ne lui donner que les droits
nécessaires et ne jamais élever l'interface ni le moteur d'inférence de NOMA.
Le pilote partagé ne devrait pas être retiré automatiquement par NOMA.

Le code source inspecté ne démontre pas à lui seul l'absence d'envoi réseau,
notamment pour toutes les dépendances. Aucun trafic réseau de l'application
exécutée n'a été capturé dans cet audit. Les binaires LHM ne sont pas signés :
leur digest vérifie la correspondance avec l'artefact GitHub, non l'identité de
chaque bibliothèque embarquée. Le dépôt [PawnIO Setup](https://github.com/namazso/PawnIO.Setup)
ne fournit qu'un README pour la version examinée. L'audit ne peut donc pas
attribuer une équivalence source/binaire à son installateur signé.

Microsoft signale par ailleurs le risque des anciens pilotes WinRing0 ; NOMA
ne doit pas les installer : [avis Microsoft](https://support.microsoft.com/en-us/windows/security/threat-malware-protection/microsoft-defender-antivirus-alert-vulnerabledriver-winnt-winring0).

## Mesures réelles

Un lecteur .NET Framework non privilégié compilé localement contre la DLL LHM
v0.9.6 officielle, sans installation de pilote, a renvoyé une température CPU
invalide et des températures GPU disponibles sur le PC de validation. Les
valeurs détaillées restent dans un rapport local privé. Les mesures varient
avec la charge. La précision face à un instrument externe,
la fréquence de rafraîchissement, la consommation du collecteur, son arrêt et
la compatibilité sur NVIDIA/Intel/portables n'ont pas été validés. La détection
GPU de NOMA a séparément été enrichie par DXGI en lecture seule : identité,
mémoire dédiée et capacité de mémoire partagée. Cette dernière est un maximum,
pas une consommation actuelle. La température continue d'utiliser les
fournisseurs déjà livrés et leurs contrôles de fraîcheur.

## Licence et redistribution

LHM est sous MPL-2.0, avec des notices de dépendances tierces à conserver et
des obligations de mise à disposition du code couvert. La source PawnIO annonce
GPL-2.0-or-later avec exception particulière ; les modules et l'installateur
ont des notices à examiner indépendamment avant redistribution. Il est
techniquement possible d'ajouter un collecteur LHM à un installeur, mais **aucun
de ces binaires n'est autorisé pour le paquet NOMA actuel** : les obligations
exactes des dépendances et la chaîne de construction de PawnIO Setup ne sont
pas résolues. Aucun support de capteurs CPU supplémentaires n'est promis.
