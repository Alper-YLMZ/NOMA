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
    expected = ast.parse("def carre(x):\n    return x * x")
    return ast.dump(tree, include_attributes=False) == ast.dump(expected, include_attributes=False)


def category(case):
    return {"arithmetic": "numeric", "force": "mechanics", "spring": "mechanics"}.get(case, case)


def score(answer, expected, numeric_correct):
    if expected is None:
        return None
    if expected == "python_square":
        return static_square(answer)
    if isinstance(expected, (int, float)):
        return numeric_correct(answer, expected)
    return answer.strip().casefold() == expected.casefold()
