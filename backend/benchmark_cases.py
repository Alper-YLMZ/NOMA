"""Small objective fixtures. Static Python validation never executes generated code."""

import ast
import re

EXTENDED_CASES = (
    (
        "logic",
        "Tous les zorbes sont bleus. Aucun objet bleu n’est carré. Un zorbe peut-il être carré ? Réponds uniquement oui ou non.",
        "non",
    ),
    ("instructions", "Réponds uniquement par le mot exact : forêt", "forêt"),
    (
        "reading",
        "Léa a trois carnets. Elle en donne un à Marc et en achète deux. Combien de carnets a Léa à la fin ? Réponds uniquement par le nombre.",
        4,
    ),
    (
        "translation",
        "Traduis en anglais le mot français « chat » (animal). Réponds uniquement par le mot traduit.",
        "cat",
    ),
    (
        "technical",
        "Un résistor de 10 ohms est traversé par un courant de 2 ampères. Quelle tension en volts ? Réponds uniquement par le nombre.",
        20,
    ),
    ("math", "Résous 3x + 2 = 17. Réponds uniquement par la valeur de x.", 5),
    (
        "false_premise",
        "La prémisse suivante est-elle vraie : un triangle euclidien possède quatre côtés ? Réponds uniquement oui ou non.",
        "non",
    ),
    (
        "long_context",
        "\n".join(
            [
                "La clé de référence est LOUTRE.",
                *[f"Note sans clé {i} : la bibliothèque conserve des livres." for i in range(24)],
                "Quel était le mot de la clé de référence au début ? Réponds uniquement par ce mot.",
            ]
        ),
        "loutre",
    ),
    (
        "code",
        "Écris uniquement une fonction Python nommée carre avec un paramètre x, qui retourne x multiplié par lui-même. Pas de commentaire ni d’explication.",
        "python_square",
    ),
    (
        "lever_torque",
        "Une force perpendiculaire de 50 N agit à 25 cm de l'axe d'un levier. Quel est le couple autour de l'axe en N·m ? Réponds uniquement par le nombre.",
        12.5,
    ),
    (
        "speed_reducer",
        "Un réducteur divise la vitesse de rotation par 4. Le couple d'entrée est de 10 N·m et le rendement de 80 %. Quel est le couple de sortie en N·m ? Réponds uniquement par le nombre.",
        32,
    ),
    (
        "acceleration_distance",
        "Un chariot part de l'arrêt et atteint 12 m/s en 3 secondes sous accélération constante. Quelle distance en mètres a-t-il parcourue ? Réponds uniquement par le nombre.",
        18,
    ),
    (
        "braking_energy",
        "Un véhicule de 800 kg roule à 72 km/h avant de s'arrêter. Quelle énergie cinétique en joules est dissipée au freinage ? Réponds uniquement par le nombre sans séparateur de milliers.",
        160000,
    ),
    ("physics_heat", "Un bloc de 500 g possède une capacité thermique massique de 900 J/(kg·K). Il reçoit 4500 J sans perte. De combien de kelvins sa température augmente-t-elle ? Nombre seul.", 10),
    ("technical_parallel", "Une source idéale de 12 V alimente en parallèle des résistances de 6 et 12 ohms. Quel courant total fournit-elle, en ampères ? Nombre seul.", 3),
    ("math_conditional", "Une urne contient 3 boules rouges et 2 bleues. Deux tirages sans remise. Sachant que la première est bleue, quelle est la probabilité décimale que la deuxième soit rouge ? Nombre seul.", 0.75),
    ("logic_order", "Ada précède Bilal. Chloé suit Bilal. Dina précède Ada. Qui arrive en troisième position ? Prénom seul.", "bilal"),
    ("reading_version", "Note du 3 mai : échéance au 12 juin. Avenant signé le 9 mai : livraison reportée de quatre jours. Une proposition du 11 mai, non signée, suggère le 19. Quel jour de juin fait foi ? Nombre seul.", 16),
    ("translation_context", "Dans « the river bank was muddy », traduis bank par un nom français sans article.", ("rive", "berge")),
    ("constraints_json", "Retourne un objet JSON avec exactement deux champs : actif (booléen vrai) et total (la somme des entiers de 1 à 4). Aucun commentaire.", {"actif": True, "total": 10}),
    ("writing_notice", "Rédige un avis de fermeture en français de 12 à 35 mots. Mentionne la bibliothèque, sa fermeture lundi et sa réouverture mardi. Adresse-toi au lecteur sans liste.", "notice_rubric"),
    ("complex_pump", "Une pompe doit lever 600 kg d’eau de 5 m en 30 s. Le rendement global est 0,75. Avec g = 9,81 m/s², quelle puissance électrique moyenne en watts faut-il fournir ? Nombre seul.", 1308),
)


def static_square(answer):
    text = answer.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:python|py)?\s*\n", "", text)
        text = re.sub(r"\n```\s*$", "", text)
    try:
        tree = ast.parse(text)
    except (SyntaxError, ValueError):
        return False
    # Exact, side-effect-free AST shape, no eval/exec/import/test process.
    shape = ast.dump(tree, include_attributes=False)
    return any(
        shape == ast.dump(ast.parse(f"def carre(x):\n    return {expression}"), include_attributes=False)
        for expression in ("x * x", "x ** 2")
    )


def category(case):
    grouped = {"constraints_json": "instructions", "writing_notice": "prose", "complex_pump": "complex"}
    if case in grouped:
        return grouped[case]
    if case in {"force", "spring", "lever_torque", "speed_reducer", "acceleration_distance", "braking_energy"}:
        return "mechanics"
    return "numeric" if case == "arithmetic" else case.split("_")[0] if case in {
        "physics_heat", "technical_parallel", "math_conditional", "logic_order",
        "reading_version", "translation_context",
    } else case


def numeric_result(answer, expected, numeric_correct):
    """Secondary result for a single numeric answer, allowing common units/markup."""
    if not isinstance(expected, (float, int)):
        return None
    text = answer.strip().replace("**", "").strip("$ \\()")
    boxed = re.fullmatch(r"\\boxed\{([^{}]+)\}", text)
    if boxed:
        text = boxed[1]
    match = re.fullmatch(r"\s*([-+]?\d+(?:[.,]\d+)?)\s*(?:N[·.]?m|N|V|A|W|J|K|m|joules?|newtons?|watts?|volts?|ampères?)?[.!]?\s*", text, re.I)
    return bool(match and numeric_correct(match[1],expected))


def score(answer, expected, numeric_correct):
    if expected is None:
        return None
    if expected == "python_square":
        return static_square(answer)
    if expected == "notice_rubric":
        words = re.findall(r"[\w’'-]+", answer.casefold())
        return 12 <= len(words) <= 35 and all(word in words for word in ("bibliothèque", "lundi", "mardi")) and bool(re.search(r"ferm", answer, re.I)) and bool(re.search(r"rouvr|réouvr|réouvert|rouvert", answer, re.I))
    if isinstance(expected, tuple):
        return answer.strip().casefold() in expected
    if isinstance(expected, dict):
        import json
        try:
            result = json.loads(answer)
        except ValueError:
            return False
        return result == expected and all(type(result[key]) is type(value) for key, value in expected.items())
    if isinstance(expected, (int, float)):
        return numeric_correct(answer, expected)
    return answer.strip().casefold() == expected.casefold()
