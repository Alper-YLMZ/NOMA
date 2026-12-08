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
    if case in {"force", "spring", "lever_torque", "speed_reducer", "acceleration_distance", "braking_energy"}:
        return "mechanics"
    return "numeric" if case == "arithmetic" else case


def score(answer, expected, numeric_correct):
    if expected is None:
        return None
    if expected == "python_square":
        return static_square(answer)
    if isinstance(expected, (int, float)):
        return numeric_correct(answer, expected)
    return answer.strip().casefold() == expected.casefold()
