# API développeur locale

L’API est désactivée par défaut. Dans **Réglages → API locale**, choisissez un port puis activez l’écoute. La clé reste locale et peut être renouvelée ; l’ancienne devient immédiatement invalide. Quitter NOMA désactive l’écoute. Aucun port de pare-feu n’est ouvert automatiquement.

Le réglage **Cet ordinateur** écoute sur `127.0.0.1`. **Réseau local** ouvre volontairement l’écoute aux interfaces IPv4. Dans ce second mode, NOMA écoute en HTTP sur les interfaces IPv4 locales et refuse les clients dont l’adresse n’est ni privée ni loopback. Réservez-la à un réseau de confiance : HTTP ne chiffre pas la clé ni les messages. Ne la publiez pas sur Internet. Aucun accès aux discussions, fichiers, téléchargements ou réglages n’est exposé par cette API.

Le profil personnel de l’interface reste exclu des requêtes LAN. La clé est révélée depuis le panneau API à la demande. Le statut général de l’application ne la contient pas.

Fermer la fenêtre Windows laisse le service et l’API actifs dans la zone de notification. Ouvrez NOMA depuis son icône pour retrouver la fenêtre. **Quitter NOMA** arrête le service, la génération et les serveurs Studio.

## Routes

- `GET /v1/models`
- `POST /v1/chat/completions`, texte uniquement, avec ou sans streaming SSE.
- En-tête obligatoire : `Authorization: Bearer VOTRE_CLE`.

Le modèle `noma` (ou `noma-auto`) choisit automatiquement l’effort. Les alias `noma-instant`, `noma-comfort`, `noma-reflect` et `noma-deep` demandent un niveau manuel, jamais un fichier de modèle particulier. Le modèle reste choisi parmi les références préparées et compatibles.

```python
from openai import OpenAI

client = OpenAI(base_url="http://127.0.0.1:8787/v1", api_key="VOTRE_CLE_NOMA")
response = client.chat.completions.create(
    model="noma",
    messages=[{"role": "user", "content": "Explique ce que fait une pile en programmation."}],
    max_tokens=300,
)
print(response.choices[0].message.content)
```

La compatibilité est partielle : messages texte `system`, `developer`, `user`, `assistant`, `model`, `max_tokens` et `stream`. Les consignes système du client sont incluses comme instructions de son application. Il n’y a pas d’outils, d’embeddings, de JSON Schema, d’API Responses ou d’accès aux photos par cette route dans cette V1. `max_tokens` est un plafond, borné aussi par le mode et le contexte ; une très petite limite désactive le raisonnement interne afin de laisser une place à la réponse.

Une seule génération est exécutée à la fois, partagée avec l’interface. Une requête pendant un calibrage ou une autre réponse reçoit HTTP 429. Les réponses API ne sont pas ajoutées à l’historique de l’interface.


Depuis 0.2, les alias de niveau respectent les modèles attribués dans les réglages de l’application. Les garde-fous thermiques et la pause/reprise s’appliquent à la génération partagée. L’API LAN ne peut pas changer les modèles, déclencher un téléchargement, exporter les benchmarks ou modifier les seuils ; ces opérations restent sur l’API privée de l’interface.
