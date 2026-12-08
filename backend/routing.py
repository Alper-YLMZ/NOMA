"""Small, explainable router. No additional AI or online classification call."""

import re

USAGES = {
    "balanced": "Polyvalent",
    "writing": "Rédaction",
    "documents": "Documents",
    "code": "Code et logique",
}
COMPLEX = re.compile(
    r"\b(code|python|javascript|typescript|algorithme|équation|equation|démontre|demontre|calcule|calcul|math|debug|sql|compare|comparaison|analyse|résume|résumé|synthèse|mécanique|mecanique|physique|force|forces|newton|ressort|raideur|énergie|energie|accélération|acceleration|cinématique|cinematique|statique|couple|contrainte|contraintes)\b",
    re.I,
)
ARITHMETIC = re.compile(
    r"\d+(?:[.,]\d+)?\s*(?:[+×*÷/^−-]|fois|multipli[ée]e?\s+par|divis[ée]e?\s+par|moins|plus)\s*[-+]?\d+",
    re.I,
)
MECHANICS = re.compile(
    r"\b(?:m[ée]canique|cin[ée]matique|levier|r[ée]ducteur|raideur|ressorts?|"
    r"couple\s+(?:moteur|d['’]entr[ée]e|de\s+(?:sortie|serrage|rotation))|"
    r"[ée]nergie\s+(?:cin[ée]tique|[ée]lastique)|moment\s+(?:de\s+force|d['’]inertie)|"
    r"freinage|acc[ée]l[ée]ration)\b|\d\s*(?:N[·⋅.]m|km/h|rad/s\b)",
    re.I,
)


def route(profile, mode, messages):
    primary = profile["model"]
    fast = profile.get("fast_model")
    question = messages[-1]["content"]
    if not fast:
        return primary, "Un seul modèle validé pour cet ordinateur."
    if mode == "instant":
        return fast, "Le mode Instantané privilégie le modèle léger."
    if (
        mode in ("reflect", "deep")
        or COMPLEX.search(question)
        or MECHANICS.search(question)
        or ARITHMETIC.search(question)
        or len(question) > 1600
    ):
        return primary, "La question ou le niveau d’effort justifie le profil principal."
    return fast, "Le profil léger suffit pour cet échange courant."


def estimate_effort(question):
    """A bounded, explainable estimate; never an assertion of model certainty."""
    text = question.lower().strip()
    if re.fullmatch(r"(bonjour|salut|hello|merci|bonsoir|coucou)[\s!?.]*", text):
        return "instant", "Un échange court ne nécessite pas de calcul approfondi."
    deep = re.search(
        r"(en profondeur|approfondi|architecture|audit|démontre|démontr|preuve|stratégie|optimis|optimiser|théorème|plusieurs contraintes|étape par étape)",
        text,
    )
    if deep or len(text) > 4000:
        return "deep", "La demande comporte une analyse poussée ou plusieurs étapes."
    if COMPLEX.search(text) or MECHANICS.search(text) or len(text) > 1100 or ARITHMETIC.search(text):
        return (
            "reflect",
            "Le calcul, le code ou la comparaison mérite une vérification plus attentive.",
        )
    if len(text) < 110 and re.search(
        r"(définis|définition|capitale|traduis|traduction|quelle heure)", text
    ):
        return "instant", "La demande est courte et ciblée."
    return "comfort", "Un échange courant convient au profil équilibré."


def task_category(messages):
    """Transparent local intent estimate, complemented by measured category scores.

    Structural signals (fences, operators, units, conversation context) matter
    alongside language cues. This classifier is deliberately not called an LLM
    understanding or a certainty estimate.
    """
    text = messages[-1]["content"]
    if "```" in text or re.search(
        r"(?:^|\n)\s*(?:def |class |import |function |const |SELECT\s)", text, re.I
    ):
        return "code"
    if re.search(r"\d\s*(?:kg|N/m|m/s|joules?|newtons?|ohms?|volts?)", text, re.I):
        return "technical" if re.search(r"ohm|volt|ampère", text, re.I) else "mechanics"
    if MECHANICS.search(text):
        return "mechanics"
    if ARITHMETIC.search(text):
        return "numeric"
    if re.search(r"[=∫∑√]|\\(?:frac|int|sqrt)|\b(?:équation|théorème|démontr)", text, re.I):
        return "math"
    if sum(len(item.get("content", "")) for item in messages) > 8000:
        return "long_context"
    if re.search(r"\b(traduis|traduire|traduction|translate)\b", text, re.I):
        return "translation"
    if re.search(r"\b(python|code|algorithme|programmation|debug)\b", text, re.I):
        return "code"
    if re.search(r"\b(logique|déduis|déduction|prémisse)\b", text, re.I):
        return "logic"
    return "prose"
