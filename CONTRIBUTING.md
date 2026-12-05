# Contribuer à NOMA

NOMA privilégie une sélection compréhensible, des téléchargements limités et un ordinateur qui reste utilisable pendant la génération.

- Gardez la détection matérielle en lecture seule. Pas d’installation de pilote, de modification matérielle du registre, de réglage de fréquence ou de plan d’alimentation.
- Tout modèle ajouté doit disposer d’une source identifiée, d’une licence vérifiée, d’un fichier GGUF unique, d’une révision figée, d’une taille et d’une empreinte SHA-256. Documentez sa place dans les règles de sélection.
- Une vitesse mesurée ne vaut pas une évaluation de qualité. Décrivez la machine, le moteur, le contexte et la question utilisés.
- Les tests unitaires ne doivent pas télécharger de poids ni solliciter de service d’inférence externe. Les essais réels sont explicites, bornés et enregistrés séparément.
- N’ajoutez pas de télémétrie implicite. Ne commitez ni conversations, ni journaux personnels, ni modèles.
- Utilisez des messages d’erreur concrets en français. Préservez les états d’arrêt, de reprise et de manque de mémoire.

Avant une proposition de changement, exécutez les tests, le contrôle Python, le formatage et la construction du client. Indiquez les machines réellement testées et les cas qui restent à vérifier.


L’installateur est autorisé à créer et retirer sa propre entrée de désinstallation HKCU et ses raccourcis. Le moteur ne doit pas modifier les réglages matériels. Les choix de modèle par niveau sont facultatifs et réversibles ; les contrôles de mémoire et de température s’appliquent aussi aux choix manuels.

Pour un rapport de performance, exportez les mesures depuis une instance de test, relisez le JSON et utilisez le modèle d’issue Benchmark lorsqu'il sera disponible. Ne mélangez pas des séries effectuées avec des versions de moteur, contextes, alimentations ou états thermiques différents. Distinguez résultats exacts, vérifications limitées et appréciation humaine.
