# Modèles NOMA 0.2

Le catalogue est distinct des fichiers installés. NOMA choisit un modèle principal et, sur une configuration appropriée, un profil rapide. Les photos ajoutent un projecteur et, si nécessaire, un modèle compact.

| Famille | Référence | Téléchargement | Usage indicatif | Licence |
| --- | --- | ---: | --- | --- |
| Qwen | [Qwen3.5 · 0,8B](https://huggingface.co/unsloth/Qwen3.5-0.8B-GGUF) | 0.53 Go | Chat multilingue, code et raisonnement | Apache-2.0 |
| Qwen | [Qwen3.5 · 2B](https://huggingface.co/unsloth/Qwen3.5-2B-GGUF) | 1.28 Go | Chat multilingue, code et raisonnement | Apache-2.0 |
| Qwen | [Qwen3.5 · 4B](https://huggingface.co/unsloth/Qwen3.5-4B-GGUF) | 2.74 Go | Chat multilingue, code et raisonnement | Apache-2.0 |
| Qwen | [Qwen3.5 · 9B](https://huggingface.co/unsloth/Qwen3.5-9B-GGUF) | 5.68 Go | Chat multilingue, code et raisonnement | Apache-2.0 |
| SmolLM2 | [smollm2-1.7b-instruct-q4_k_m.gguf](https://huggingface.co/HuggingFaceTB/SmolLM2-1.7B-Instruct-GGUF) | 1.06 Go | CPU et mémoire réduite, anglais surtout | Apache-2.0 |
| SmolLM3 | [SmolLM3](https://huggingface.co/ggml-org/SmolLM3-3B-GGUF) | 1.92 Go | Chat multilingue et raisonnement sur CPU | Apache-2.0 |
| Granite | [granite-4.0-micro](https://huggingface.co/ibm-granite/granite-4.0-micro-GGUF) | 2.10 Go | Documents, rédaction et instructions structurées | Apache-2.0 |
| Granite | [granite-3.3-2b-instruct](https://huggingface.co/ibm-granite/granite-3.3-2b-instruct-GGUF) | 1.55 Go | Documents courts et mémoire modeste | Apache-2.0 |
| Granite | [granite-3.3-8b-instruct](https://huggingface.co/ibm-granite/granite-3.3-8b-instruct-GGUF) | 4.94 Go | Documents et rédaction sur carte graphique | Apache-2.0 |
| Ministral | [Ministral-3-3B-Instruct-2512](https://huggingface.co/unsloth/Ministral-3-3B-Instruct-2512-GGUF) | 2.15 Go | Chat et rédaction en français | Apache-2.0 |
| Ministral | [Ministral-3-8B-Instruct-2512](https://huggingface.co/unsloth/Ministral-3-8B-Instruct-2512-GGUF) | 5.20 Go | Français, rédaction et usage général sur GPU | Apache-2.0 |
| Ministral | [Ministral-3-14B-Instruct-2512](https://huggingface.co/unsloth/Ministral-3-14B-Instruct-2512-GGUF) | 8.24 Go | Carte graphique avec beaucoup de mémoire | Apache-2.0 |
| Phi | [Phi-4-mini-instruct](https://huggingface.co/unsloth/Phi-4-mini-instruct-GGUF) | 2.49 Go | Logique, code et consignes précises | MIT |

Toutes les références utilisent Q4_K_M. La taille sur disque ne représente pas toute la mémoire nécessaire. Les révisions et SHA-256 sont épinglés dans backend/catalogue.json.

Les catégories reposent sur les fiches des éditeurs et des règles prudentes. La présence au catalogue ne constitue pas un résultat de benchmark : seuls les modèles essayés sur le PC de validation disposent de mesures locales.


Dans les réglages, les alternatives sont filtrées par mémoire disponible avec une marge de sécurité. Le choix par niveau est facultatif. Un téléchargement éventuel est annoncé, puis un essai de fonctionnement précède son activation ; l’ancien choix est conservé si cet essai échoue. Le bouton de réinitialisation rétablit le routage recommandé. La présence d’un mode de raisonnement dans le template n’est pas une garantie de qualité en calcul ou mécanique.
