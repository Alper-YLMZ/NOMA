# Télémétrie Windows : sources, sûreté et prochaine étape

Étude du 5 décembre 2026, à partir des sources officielles de
[LibreHardwareMonitor 0.9.6](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor/releases/tag/v0.9.6).

Le [projet de bibliothèque](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor/blob/v0.9.6/LibreHardwareMonitorLib/LibreHardwareMonitorLib.csproj)
cible notamment .NET Framework 4.7.2 et annonce MPL-2.0. Il référence plusieurs
dépendances et contient des modules PawnIo pour les familles CPU/SMU/contrôleurs.
Le [point d'entrée Computer](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor/blob/v0.9.6/LibreHardwareMonitorLib/Hardware/Computer.cs)
permet de sélectionner CPU, GPU, mémoire, carte mère et autres familles. La
[documentation officielle](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor/blob/v0.9.6/README.md)
indique que certains capteurs demandent des privilèges administrateur. Sa
suggestion d'élever l'application entière n'est pas retenue pour NOMA.

## Diagnostic local

Après un calibrage ou une comparaison, NOMA écrit un fichier JSON dans le sous-dossier `hardware-reports` de son répertoire de données. Le bouton des réglages ouvre ce dossier. Le rapport associe les mesures à leur date et conserve les états de disponibilité. Il est construit à partir de champs techniques autorisés. Son envoi éventuel relève de l’utilisateur.

Le fournisseur WDDM interroge le pilote graphique installé et complète ADL sur AMD et les mesures des autres fournisseurs lorsque le pilote expose la température. Sur la RX 6700 XT testée, ADL et WDDM ont relevé 44 °C et ADL a relevé 51 °C au point chaud. Le processeur du même poste ne publiait pas de température exploitable sans fournisseur supplémentaire. [Structure de mesure WDDM et unités](https://learn.microsoft.com/en-us/windows-hardware/drivers/ddi/d3dkmthk/ns-d3dkmthk-_d3dkmt_adapter_perfdata)

## Fournisseurs livrés

- CPU/RAM/batterie : psutil en lecture seule, toutes les secondes.
- AMD : API du pilote existant, chargée depuis le chemin système, dans un enfant
  persistant non privilégié. IPC bornée à trois secondes, arrêt du seul enfant en
  cas de blocage, délai de soixante secondes avant nouvelle tentative.
- NVIDIA : interrogation de l'outil constructeur existant. Les identifiants de
  GPU sont distingués ; cette branche exige encore une validation physique NVIDIA.
- WMI LibreHardwareMonitor/OpenHardwareMonitor déjà présent : solution de secours,
  sans installation automatique. Les sondages peuvent encore créer PowerShell ;
  ils sont séparés de l'échantillonnage CPU/RAM pour ne pas le bloquer.

La température et la puissance sont relues environ toutes les cinq secondes ;
les afficher toutes les secondes ne signifie pas que le capteur a été relu.
Les déclarations d’interface AMD suivent le SDK officiel crédité dans `docs/licenses/AMD-ADL-SDK.txt`. Les sorties vidéo d’une même carte sont regroupées par adresse PCI ; deux cartes de même nom conservent leurs identités distinctes.
Chaque valeur accessible expose unité, source, identité, date, âge et validité.
Les sources agrégées sont annoncées comme telles. L'énergie GPU reste une
intégration de puissance du périphérique, pas l'énergie de NOMA ni du PC entier.

## Adaptateur LibreHardwareMonitor envisagé

Le bon périmètre est un fournisseur séparé, persistant, avec un protocole de
mesures en lecture seule. CPU/GPU/mémoire seraient activés d'abord ; carte mère,
EC, ventilateurs et stockage demandent une validation matérielle distincte.
La bibliothèque et ses dépendances devraient être figées, vérifiées et leurs
licences redistribuées. Aucun de ces binaires n'est livré dans cette étape.
L'[audit local du 5 décembre 2026](LHM-PAWNIO-AUDIT-2026-12-05.md) décrit les
artefacts officiels examinés, les mesures effectivement obtenues et les raisons
de ne pas installer le pilote à ce stade.

Si PawnIO est nécessaire, l'installateur officiel et sa signature Authenticode
doivent être vérifiés avant de proposer un consentement distinct. NOMA ne doit jamais
installer WinRing0, modifier l'antivirus ou élever toute son interface. Un pilote
partagé ne doit pas être retiré avec la désinstallation de NOMA.

## Règles de régulation

Les seuils conservateurs de NOMA sont CPU 85 °C, GPU 83 °C et point chaud GPU
95 °C. Ce ne sont pas des limites constructeur ni des Tjmax déduits. La reprise
requiert une lecture fraîche sous le seuil d'hystérésis du composant concerné.
Une donnée absente, périmée ou datée du futur ne peut pas libérer une pause après
surchauffe. L'annulation reste disponible. L'absence de capteur dès le démarrage
ne bloque pas l'usage ; les garde-fous mémoire et la régulation des ressources
restent actifs. Cette politique ne remplace pas les protections du matériel.
